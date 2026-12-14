import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import {
  GREEN,
  RED,
  UNKNOWN,
  decideVerdict,
  failingCount,
  floorOf,
  packOptions,
  parseArgs,
  pullRequestFrom,
  run,
  runsPastFloor,
  spawnOutcome,
  suiteOptions,
} from '../scripts/open-pr.js';

const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

function capture() {
  return {
    text: '',
    write(chunk) {
      this.text += chunk;
      return true;
    },
  };
}

/**
 * A `gh` whose answers are written here and nowhere else. Call order decides which `run list` answer is
 * served: the first one is the floor read before the creation, every later one is a poll of that same
 * question after the deciding event.
 *
 * `created` is the whole answer of `pr create` — the URL it printed, or a refusal with what it said —
 * and `list` is the answer of `pr list`, which is read only once that creation failed: `{ rows }` for
 * the pull request of this head, or `{ ok: false, stderr }` for a read that could not answer.
 *
 * Both spellings of the creation option are read, `created` and the older `create`. A helper that dropped
 * one of them left the tests written against it silently exercising the default success, which is a test
 * that asserts nothing about the failure it writes.
 */
function gh({
  created,
  create,
  list = { rows: [] },
  snapshot = [],
  runs = [],
  conclusion = 'success',
  jobs = null,
  watch = {},
} = {}) {
  const creation = created ??
    create ?? { ok: true, stdout: 'https://github.com/MaxGB23/funky-secure/pull/42\n', stderr: '' };
  const calls = [];
  const budgets = [];
  let lists = 0;

  const exec = (args, options) => {
    calls.push(args.join(' '));
    budgets.push({ call: args.join(' '), timeoutMs: options?.timeoutMs ?? null });
    const [group, action] = args;

    if (group === 'pr' && action === 'create') return { ...creation };
    if (group === 'pr' && action === 'list') {
      if (list.ok === false) return { ok: false, stdout: '', stderr: list.stderr ?? '' };
      // A raw answer lets a test hand back what `gh` would never print on purpose: the lookup is the
      // one place where a garbled answer and an empty one decide between red and unknown.
      if (typeof list.stdout === 'string') return { ok: true, stdout: list.stdout, stderr: '' };
      return { ok: true, stdout: JSON.stringify(list.rows ?? []), stderr: '' };
    }
    if (group === 'run' && action === 'list') {
      lists += 1;
      return { ok: true, stdout: JSON.stringify(lists === 1 ? snapshot : runs), stderr: '' };
    }
    if (group === 'run' && action === 'watch') {
      return { ok: watch.ok ?? true, timedOut: watch.timedOut === true, stdout: '', stderr: '' };
    }
    if (group === 'run' && action === 'view') {
      // The matrix travels with the answer: the verdict is read from the jobs, so a stub without them
      // is a run nobody can judge, and that is exactly what the gate refuses to call green.
      return {
        ok: true,
        stdout: JSON.stringify({
          status: 'completed',
          conclusion,
          jobs: (jobs ?? [{ name: 'test', conclusion }]).map((job) => ({ ...job })),
        }),
        stderr: '',
      };
    }

    return { ok: false, stdout: '', stderr: `unexpected gh ${args.join(' ')}` };
  };

  return { exec, calls, budgets };
}

/**
 * The packed-set gate's child, answered here and nowhere else, in the style of `gh()`: the real step is
 * `npm run pack:check`, and a test that spawned it would run npm and `npm pack` for every case.
 */
function packGuard(answer) {
  return () => answer;
}

const PACK_GREEN = {
  ok: true,
  stdout:
    'pack-guard: 65 packed files against 10 entries of the files contract\n' +
    'pack-guard: the packed set is the files contract\n',
};

/** A body file in a fresh temporary directory, removed when the test ends. */
function bodyFile(t, text) {
  const directory = mkdtempSync(join(tmpdir(), 'open-pr-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const path = join(directory, 'body.md');
  writeFileSync(path, text);
  return path;
}

const BODY = 'Closes #7\n\n## Summary\n- the ritual in one command\n';

function argvFor(path, timeout = 30) {
  return [
    '--base', 'main',
    '--head', 'feat/open-pr',
    '--title', 'the ritual in one command',
    '--body-file', path,
    '--label', 'type:docs',
    '--timeout', String(timeout),
  ];
}

test('reads the whole ritual from the command line and names every part that is missing', () => {
  const { options, problems } = parseArgs([
    '--base', 'develop',
    '--head', 'docs/open-pr',
    '--title', 'the ritual in one command',
    '--body-file', 'body.md',
    '--label', 'type:docs',
    '--repo', 'MaxGB23/funky-secure',
    '--timeout', '90',
  ]);

  assert.deepEqual(problems, []);
  assert.deepEqual(options, {
    base: 'develop',
    head: 'docs/open-pr',
    title: 'the ritual in one command',
    bodyFile: 'body.md',
    label: 'type:docs',
    repo: 'MaxGB23/funky-secure',
    timeout: 90,
  });

  assert.equal(parseArgs([]).options.base, 'main', 'the base is a default, not a required option');
  assert.equal(parseArgs(['--base', 'main', '--label', 'type:docs']).problems.length, 2, 'title and body file');
  assert.match(parseArgs(['--head']).problems[0], /--head needs a value/);
  assert.match(parseArgs(['--lisence', 'MIT']).problems[0], /unknown option "--lisence"/);
  assert.match(parseArgs(['--timeout', 'soon']).problems[0], /--timeout takes a positive number of seconds/);
  assert.match(parseArgs(['main']).problems[0], /unexpected argument "main"/);
});

test('the gate is the matrix, and the summary is not', () => {
  const completed = (conclusion, jobs) => ({ status: 'completed', conclusion, jobs });

  assert.equal(decideVerdict(completed('success', [{ name: 'test', conclusion: 'success' }])).code, GREEN);
  // A skipped job is the guard working, not a failure: `pr-policy` skips a draft pull request.
  assert.equal(decideVerdict(completed('success', [{ name: 'pr-policy', conclusion: 'skipped' }])).code, GREEN);
  // The reading that makes a red check look green, and the reason this module keeps no rule of its own.
  assert.equal(decideVerdict(completed('success', [{ name: 'test', conclusion: 'failure' }])).code, RED);
  assert.equal(decideVerdict(completed('failure', [{ name: 'test', conclusion: 'failure' }])).code, RED);
  // A run still going, and one that answers no job, are unknown rather than failures.
  assert.equal(decideVerdict({ status: 'in_progress', conclusion: null, jobs: [] }).code, UNKNOWN);
  assert.equal(decideVerdict(completed('success', [])).code, UNKNOWN);
  assert.equal(decideVerdict(null).code, UNKNOWN);
  // The four states a job can report without answering: they were red here until \`B33\`, and they are
  // undecided now — a job that never executed is not a verdict on the code the pull request carries.
  for (const conclusion of ['cancelled', 'action_required', 'stale', null]) {
    assert.equal(
      decideVerdict(completed('success', [{ name: 'test', conclusion }])).code,
      UNKNOWN,
      `a job concluding ${conclusion} never answered`,
    );
  }
});

test('counts the failures the reporter summarized, in either reporter', () => {
  assert.equal(failingCount('ℹ tests 8\nℹ pass 6\nℹ fail 2\n'), 2, 'the spec reporter');
  assert.equal(failingCount('# pass 0\n# fail 3\n'), 3, 'TAP');
  assert.equal(failingCount('a suite that died before it summarized'), null);
  assert.equal(failingCount(undefined), null);
});

test('the run is chosen by its commit, not by being the newest of the branch', () => {
  const runs = [
    { databaseId: 11, headSha: 'ffffffffffffffffffffffffffffffffffffffff', conclusion: 'success' },
    { databaseId: 22, headSha: SHA, conclusion: 'success' },
    { databaseId: 7, headSha: SHA, conclusion: 'failure' },
  ];
  const ids = (list) => list.map((entry) => entry.databaseId);

  assert.equal(floorOf(runs, SHA), 22, 'the floor is the newest run of this commit, not of the branch');
  assert.deepEqual(ids(runsPastFloor(runs, SHA, 22)), [], 'a run at or below the floor cannot decide it');
  assert.deepEqual(ids(runsPastFloor(runs, SHA, 7)), [22], 'and a run past the floor is the candidate');
  assert.deepEqual(ids(runsPastFloor(runs, SHA, 0)), [22, 7], 'with no floor, every run of the commit');
  assert.equal(floorOf(runs, 'not-a-sha'), 0, 'a commit with no run has no floor');
  assert.equal(floorOf(undefined, SHA), 0, 'an unreadable answer is no run, not a crash');
  assert.deepEqual(runsPastFloor(undefined, SHA, 0), [], 'and it selects nothing instead of throwing');
});

test('the pull request number comes from the URL the creation printed', () => {
  assert.deepEqual(pullRequestFrom('https://github.com/MaxGB23/funky-secure/pull/42\n'), {
    url: 'https://github.com/MaxGB23/funky-secure/pull/42',
    number: 42,
  });
  assert.equal(pullRequestFrom('warning: something\n'), null);
});

test('a red suite refuses before anything is created and names the failing count', async () => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({
    argv: argvFor('body.md'),
    suite: () => ({ ok: false, stdout: 'ℹ tests 8\nℹ pass 6\nℹ fail 2\n' }),
    exec,
    out,
    err,
  });

  assert.equal(code, RED);
  assert.match(err.text, /the suite is red \(2 failing tests\), so nothing was created/);
  assert.equal(calls.length, 0, 'no gh call, so no pull request');
  assert.equal(out.text, '');
});

test('a suite killed at its ceiling is unknown, never a red', async () => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({
    argv: argvFor('body.md'),
    // `node --test` on a test that opens a server and never closes it does not fail: it hangs, and
    // `spawnSync` killed at its timeout leaves no status. The reporter's summary it did print says two
    // tests failed, and that is not evidence: the summary of a killed run is a run that never ended.
    suite: () => ({ ok: false, timedOut: true, stdout: 'ℹ tests 8\nℹ pass 6\nℹ fail 2\n' }),
    exec,
    out,
    err,
  });

  assert.equal(code, UNKNOWN, 'a ceiling is not a red suite');
  assert.match(
    out.text,
    // The ceiling a human reads to decide whether to raise it has to be the one the suite was handed,
    // and that is the smaller of the suite's own ceiling, `suiteOptions().timeout`, and the budget the
    // command declares — 30s here, not the constant.
    new RegExp(
      `the suite did not answer within its ceiling of ${Math.min(suiteOptions().timeout, 30_000) / 1000}s`,
    ),
    'the suite is named, with the ceiling it actually received',
  );
  assert.match(out.text, /nothing was created and its verdict is unknown/);
  assert.match(out.text, /this is not a failure/);
  assert.doesNotMatch(out.text, /failing test/, 'no test failed, so no count of failing tests is reported');
  assert.doesNotMatch(err.text, /is red/, 'a ceiling is never a red');
  assert.doesNotMatch(err.text, /failing test/, 'and the red branch never prints its count for it');
  assert.equal(calls.length, 0, 'nothing is created on an answer nobody gave');
});

test('a child killed at its ceiling is timedOut, and a child that answered is not', () => {
  // The whole of I-78 rests on this: `spawnSync` killed at its `timeout` leaves no status, and that
  // absence is the only evidence that the bound was reached rather than the command answering. A stub
  // here would pin the stub, so this spawns the real thing — this interpreter, hanging inline, against a
  // ceiling it cannot meet — and reads the two answers `defaultSuite` and `defaultPack` both read.
  const killed = spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 60_000)'], { timeout: 250 });
  assert.equal(killed.status, null, 'a kill leaves no status to read');
  assert.deepEqual(spawnOutcome(killed), { ok: false, timedOut: true }, 'a ceiling is not a red');

  const passed = spawnSync(process.execPath, ['-e', 'process.exit(0)']);
  assert.deepEqual(spawnOutcome(passed), { ok: true, timedOut: false }, 'an answer is not a ceiling');

  const failed = spawnSync(process.execPath, ['-e', 'process.exit(1)']);
  assert.deepEqual(
    spawnOutcome(failed),
    { ok: false, timedOut: false },
    'a child that failed has a status, so its red is a red',
  );
});

test('a red packed-set gate refuses before anything is created and writes the gate\'s output', async (t) => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard({
      ok: false,
      stdout: 'pack-guard: tests/fixtures/leak.json must not ship: it is not in the files contract\n',
    }),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, RED);
  assert.match(
    err.text,
    /open-pr: refusing: the packed-set gate is red, so nothing was created/,
    'the refusal names the gate it came from',
  );
  assert.match(err.text, /tests\/fixtures\/leak\.json must not ship/, "the child's output travels");
  assert.doesNotMatch(err.text, /the suite is red/, "the gate's message is its own, never the suite's");
  assert.equal(calls.length, 0, 'no gh call, so no pull request');
  assert.match(out.text, /open-pr: suite green/, 'the suite ran first and said so');
  assert.doesNotMatch(out.text, /packed set green/, 'a red gate is not a green one');
});

test('a packed-set gate that reaches its ceiling is unknown, never a red', async (t) => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    // A gate killed at its ceiling did not fail: it never answered.
    pack: packGuard({ ok: false, timedOut: true, stdout: 'pack-guard: still packing\n' }),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, UNKNOWN, 'a ceiling is not a red check');
  assert.match(
    out.text,
    // The ceiling a human reads to decide whether to raise it has to be the ceiling the child was
    // handed, and that is now the smaller of the gate's own ceiling, `packOptions().timeout`, and the
    // budget the command declares — 30s here, not the constant.
    new RegExp(`the packed-set gate did not answer within its ceiling of ${Math.min(packOptions().timeout, 30_000) / 1000}s`),
  );
  assert.match(out.text, /nothing was created and its verdict is unknown/);
  assert.match(out.text, /this is not a failure/);
  assert.doesNotMatch(err.text, /is red/, 'a ceiling is never a red');
  assert.equal(calls.length, 0, 'nothing is created on an answer nobody gave');
});

test('the wait gets what is left of the budget, not the whole of it again', async (t) => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();
  let clock = 0;
  const now = () => clock;
  // Two children before the wait, each costing a third of the 60s these tests declare. The wait may
  // spend 20 of them; printing 60 would print a number nobody has, and polling as if it had 60 would
  // spend one. `run list` polls once per 15s of budget, so 20s buys two polls and 60 buys four.
  const spending = (args, options) => {
    const answer = exec(args, options);
    clock += 20_000;
    return answer;
  };

  const code = await run({
    argv: argvFor(bodyFile(t, BODY), 60),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec: spending,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    now,
    sleep: async () => {},
    out,
    err,
  });

  // The first `run list` is the floor, read before anything exists; the rest are the wait's.`ceil(20/15)`
  // attempts, plus the read that closes the set: three for 20s of budget, five for 60.
  const polls = calls.filter((call) => call.startsWith('run list')).length - 1;
  assert.match(out.text, /waiting for the runs of \S+ \(up to 20s\)/, 'the wait prints what it has');
  assert.doesNotMatch(out.text, /up to 60s/, 'never the number it was told at the start');
  assert.equal(polls, 3, 'and it polls what 20s buys, not what 60 would');
  assert.equal(code, UNKNOWN, 'nothing appeared, so the answer is unknown and not a red');
});

test('every run view spends from the same budget, so the second is not a fresh ceiling', async (t) => {
  const out = capture();
  const err = capture();
  const settled = { status: 'completed', conclusion: 'success' };
  const { exec, budgets } = gh({
    runs: [
      { databaseId: 101, headSha: SHA, ...settled },
      { databaseId: 102, headSha: SHA, ...settled },
    ],
  });
  let clock = 0;
  const now = () => clock;
  const spending = (args, options) => {
    const answer = exec(args, options);
    clock += 5_000;
    return answer;
  };

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec: spending,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    now,
    sleep: async () => {},
    out,
    err,
  });

  const views = budgets.filter((entry) => entry.call.includes('run view'));
  assert.equal(views.length, 2, 'two candidates, two reads');
  assert.ok(views[1].timeoutMs < views[0].timeoutMs, 'the second read inherits what the first left');
  assert.ok(
    views.every((entry) => entry.timeoutMs < 30_000),
    'neither read gets the whole budget again',
  );
  assert.equal(code, GREEN);
});

test('a commit the remote does not have refuses before anything is created', async (t) => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();
  const unpushed = 'b'.repeat(40);

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    // The branch on the remote is not the commit this tree is at. A pull request created from it would
    // be built from a commit nobody looked at, so its runs would say nothing about this one.
    resolveRemote: () => ({ ok: true, sha: unpushed }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, UNKNOWN, 'a commit the pull request will not contain is unknown, never a red');
  assert.match(err.text, new RegExp(`the remote branch \\S+ is at ${unpushed}`), 'the remote is named');
  assert.match(err.text, new RegExp(`your HEAD is ${SHA}`), 'and so is the commit that was not pushed');
  assert.match(err.text, /push it and run this again/, 'the fix is one command and the message says it');
  assert.match(out.text, /nothing was created so its verdict is unknown/);
  assert.equal(calls.length, 0, 'nothing is created from a commit the remote does not have');
  assert.doesNotMatch(out.text, /waiting for the runs/, 'the wait never starts');
});

test('a branch the remote does not have refuses before anything is created', async (t) => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    resolveRemote: () => ({ ok: true, sha: null }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, UNKNOWN, 'a branch that is nowhere upstream is unknown, never a red');
  assert.match(err.text, /the remote has no branch \S+/);
  assert.equal(calls.length, 0, 'a pull request needs a branch, so nothing is created');
});

test('a remote read that fails refuses instead of assuming the branch is where this tree is', async (t) => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    // A read that cannot answer is not evidence that both commits are the same one.
    resolveRemote: () => ({ ok: false, problem: 'git ls-remote: fatal: could not read from remote repository' }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, UNKNOWN, 'an unreadable remote is unknown, never a green');
  assert.match(err.text, /git ls-remote: fatal: could not read from remote repository/, 'the child speaks');
  assert.match(err.text, /the remote branch is unknown/);
  assert.equal(calls.length, 0, 'nothing is created on an answer nobody gave');
});

test('a policy refusal refuses before anything is created and prints the policy message', async (t) => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();
  const path = bodyFile(t, '## Summary\n- a body that links no issue\n');

  const code = await run({
    argv: argvFor(path),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    out,
    err,
  });

  assert.equal(code, RED);
  assert.match(err.text, /^pr-policy: the body does not link an issue/m, 'the policy prints its own message');
  assert.match(err.text, /the policy refuses this pull request, so nothing was created/);
  assert.equal(calls.length, 0, 'a refused pull request is never created');
});

test('a title that names a home directory is refused, and the policy names the title', async (t) => {
  // The title becomes the merge commit's message on `main` (`S2`), so the ritual refuses it here rather than
  // publishing it: a merged message cannot be repaired by editing the pull request afterwards.
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();
  const segment = 'acct';
  const homePath = ['C:', '\\', 'Users', '\\', segment, '\\', 'AppData'].join('');
  const argv = argvFor(bodyFile(t, BODY));
  argv[argv.indexOf('--title') + 1] = `docs: fix ${homePath} handling`;

  const code = await run({
    argv,
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    out,
    err,
  });

  assert.equal(code, RED);
  assert.match(
    err.text,
    /^pr-policy: the title: a home directory that is not a placeholder/m,
    'the policy the ritual runs does not read the title it is about to publish',
  );
  assert.match(err.text, /write <user>/, 'the refusal does not name the cure');
  assert.match(err.text, /the policy refuses this pull request, so nothing was created/);
  assert.doesNotMatch(err.text, new RegExp(segment), 'the refusal printed the account it refuses (S5)');
  assert.equal(calls.length, 0, 'a refused pull request is never created');
});

test('creates a labelled pull request, and the run of this commit decides it', async (t) => {
  const out = capture();
  const err = capture();
  const queued = runOf(21, { status: 'in_progress', conclusion: null });
  const { exec, calls } = ghFloor({
    floor: [
      { databaseId: 11, headSha: 'ffffffffffffffffffffffffffffffffffffffff', status: 'completed', conclusion: 'success' },
    ],
    polls: [[queued], [queued]],
    views: { 21: { status: 'completed', conclusion: 'success', jobs: [{ name: 'test', conclusion: 'success' }] } },
  });

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, GREEN, err.text);
  assert.equal(err.text, '');
  assert.match(
    out.text,
    /open-pr: packed set green — 65 packed files against 10 entries of the files contract/,
    'a green gate says what it found',
  );

  const created = calls.find((call) => call.startsWith('pr create'));
  assert.ok(created, 'the pull request is created');
  assert.match(created, /--label type:docs/, 'the label travels in the creation, not after it');
  assert.doesNotMatch(created, /--draft/, 'the creation is the only event, so no second one is fired');
  assert.match(created, /--base main/);
  assert.match(created, /--head feat\/open-pr/);
  assert.match(created, /--body-file /);

  assert.equal(calls.filter((call) => call.startsWith('pr ready')).length, 0, 'there is no second event to fire');

  const floorRead = calls.findIndex((call) => call.startsWith('run list'));
  assert.ok(floorRead !== -1 && floorRead < calls.indexOf(created), 'the floor is read before the creation');

  const watched = calls.find((call) => call.startsWith('run watch'));
  assert.match(watched, /^run watch 21 /, 'the run of this commit, never the newest run of the branch');
  assert.match(watched, /--exit-status/);
  assert.match(watched, /--interval 15/);

  assert.match(out.text, /https:\/\/github\.com\/MaxGB23\/funky-secure\/pull\/42/, 'the URL is printed');
  assert.match(out.text, /open-pr: run 21 {2}·/, 'the run id is printed');
  assert.match(out.text.trimEnd().split('\n').pop(), /passed$/);
  assert.match(out.text, /^ {2}test: success$/m, 'the matrix is printed, so the verdict can be audited');
  assert.match(out.text, /pull\/42 {2}· {2}passed/, 'the verdict is printed');
});

test('a run that existed before the pull request was created cannot decide it', async (t) => {
  const out = capture();
  const err = capture();
  const stale = { databaseId: 9, headSha: SHA, conclusion: 'success' };
  const { exec, calls } = gh({ snapshot: [stale], runs: [stale] });

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, UNKNOWN, 'a green run of an earlier event is not this pull request\'s answer');
  assert.equal(calls.filter((call) => call.startsWith('run watch')).length, 0, 'the stale run is never watched');
  assert.match(out.text, /no run of a1b2c3d4e5f60718293a4b5c6d7e8f9012345678 appeared within 30s; this is not a failure/);
});

test('a watch that runs out of time is unknown, never a failure', async (t) => {
  const { exec, calls } = ghFloor({
    polls: [[runOf(22, { status: 'in_progress', conclusion: null })]],
    watches: { 22: { ok: false, timedOut: true } },
    views: { 22: { status: 'in_progress', conclusion: null, jobs: [] } },
  });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'a timeout is not a red check');
  assert.equal(
    calls.filter((call) => call.startsWith('run view')).length,
    1,
    'the run is read once the wait gives up: the wait says nothing about the conclusion',
  );
  assert.match(out, /unknown — the run did not conclude within 30s; this is not a failure/);
});

test('the suite is bounded by the delivery budget, not only by its own ceiling', async (t) => {
  // `--timeout` names the budget of the delivery, and a step that runs before it cannot spend more than
  // the whole of it. The suite's own ceiling is 900s and these tests declare 30s, so the smaller number
  // has to reach the child; and the delivery inherits what the suite left, not what it declared.
  let clock = 0;
  const suiteCeilings = [];
  const ceilings = [];
  const inner = ghFloor({
    polls: [[runOf(22, { status: 'in_progress', conclusion: null })]],
    watch: { timedOut: true },
    views: { 22: { status: 'in_progress', conclusion: null, jobs: [] } },
  });
  const exec = (args, options) => {
    ceilings.push(options?.timeoutMs ?? null);
    return inner.exec(args, options);
  };

  const { code } = await runWith(t, exec, BODY, 30, {
    now: () => clock,
    suite: (options = {}) => {
      suiteCeilings.push(options.timeoutMs);
      clock += 10_000;
      return { ok: true, stdout: 'ℹ fail 0\n' };
    },
  });

  assert.equal(code, UNKNOWN, 'a watch that ran out is not a failure');
  assert.equal(suiteCeilings[0], 30_000, 'the suite is bounded by the budget when the budget is smaller');
  assert.equal(ceilings[0], 20_000, 'the delivery inherits what the suite left');
});

test('the wait reports the seconds it received, not the ones the command declared', async (t) => {
  // Budget spent before the wait makes the two numbers different, which is the only way to tell them
  // apart: with nothing spent yet, "the seconds left" and "the declared timeout" are the same value and
  // a message that prints the wrong one passes every assertion.
  let clock = 0;
  const inner = ghFloor({
    polls: [[runOf(22, { status: 'in_progress', conclusion: null })]],
    watches: { 22: { ok: false, timedOut: true } },
    views: { 22: { status: 'in_progress', conclusion: null, jobs: [] } },
  });
  // Two children before the wait — the floor read and the creation — at five seconds each.
  const exec = (args, options) => {
    const answer = inner.exec(args, options);
    clock += 5_000;
    return answer;
  };

  const { code, out } = await runWith(t, exec, BODY, 30, { now: () => clock });

  assert.equal(code, UNKNOWN);
  assert.match(
    out,
    /unknown — the run did not conclude within 20s; this is not a failure/,
    '20 of the declared 30 were left when the wait started',
  );
  assert.doesNotMatch(out, /did not conclude within 30s/, 'never the number the command was told');
});

test('a run that concluded failure exits 1 and still names the pull request', async (t) => {
  const out = capture();
  const err = capture();
  const { exec } = gh({
    snapshot: [],
    runs: [{ databaseId: 22, headSha: SHA, conclusion: 'failure' }],
    watch: { ok: false },
    conclusion: 'failure',
  });

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, RED);
  assert.match(out.text, /open-pr: run 22 {2}·/, 'the run id is printed');
  assert.match(out.text.trimEnd().split('\n').pop(), /failed$/);
  assert.match(out.text, /pull\/42 {2}· {2}failed/);
});

test('a cancelled run with a green matrix is unknown, never a failure', async (t) => {
  const out = capture();
  const err = capture();
  const { exec } = gh({
    snapshot: [],
    runs: [{ databaseId: 22, headSha: SHA, conclusion: 'cancelled' }],
    // The matrix is green and the summary is not: that disagreement is the whole point of the case.
    jobs: [{ name: 'test (ubuntu-24.04, 22)', conclusion: 'success' }],
    watch: { ok: false },
    conclusion: 'cancelled',
  });

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  // The matrix is the gate and its jobs are green; the summary disagreeing with it is the stale field
  // this tool exists to survive. Answering 1 here would say "it broke" about something that did not.
  assert.equal(code, UNKNOWN);
});

test('an incomplete command line says what is missing instead of creating anything', async () => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({ argv: ['--title', 'no label'], exec, out, err });

  assert.equal(code, UNKNOWN);
  assert.match(err.text, /--body-file is required/);
  assert.match(err.text, /--label is required/);
  assert.match(err.text, /open-pr: node scripts\/open-pr\.js --base main/);
  assert.equal(calls.length, 0);
});

test('the suite is bounded, so a hung test cannot hold the ritual open', async () => {
  const { suiteOptions } = await import('../scripts/open-pr.js');
  const options = suiteOptions();

  // `node --test` on a test that opens a server and never closes it does not fail: it hangs. This
  // script exists so a turn is never lost to a wait that cannot end, and its own suite is a child.
  assert.equal(typeof options.timeout, 'number');
  assert.ok(options.timeout > 0, 'an unbounded suite is the eight-minute turn again');
  assert.equal(options.encoding, 'utf8');
});

test('the packed-set gate is bounded by a ceiling of its own, like the suite', async () => {
  const { suiteOptions } = await import('../scripts/open-pr.js');
  const options = packOptions();

  // `npm run` on a cold cache, or behind a held lock, is the other child that can wait forever. A
  // ceiling shared with the suite would be wrong for it, and no ceiling at all is the same hang one
  // step later in the ritual.
  assert.equal(typeof options.timeout, 'number');
  assert.ok(options.timeout > 0, 'an unbounded npm run is the same hang one step later');
  assert.ok(options.timeout < suiteOptions().timeout, 'its own ceiling, not the suite\'s');
  assert.equal(options.encoding, 'utf8');
  assert.equal(options.cwd, suiteOptions().cwd, 'in the repository root, where the gate reads `files`');
  assert.ok(options.maxBuffer > 0, 'a generous buffer, because npm prints its own banner too');

  assert.equal(packOptions({ timeout: 5 }).timeout, 5, 'the caller can narrow or add to it');
  assert.ok(packOptions().timeout > 0, 'and the default is not mutated by that');
});

test('--help says how to use it and touches nothing', async () => {
  const out = capture();
  const err = capture();
  const { exec, calls } = gh();

  const code = await run({ argv: ['--help'], exec, out, err, sleep: async () => {} });

  assert.equal(code, 0, 'asking how it works is not a failure');
  assert.match(out.text, /--body-file/, 'the options are named');
  assert.match(out.text, /--label/, 'including the one that travels in the creation');
  assert.equal(calls.length, 0, 'a question must not create anything');
  assert.equal(err.text, '');
});

const PR_URL = 'https://github.com/MaxGB23/funky-secure/pull/42\n';

function completedGreen() {
  return {
    status: 'completed',
    conclusion: 'success',
    jobs: [{ name: 'test (ubuntu-24.04, 22)', conclusion: 'success' }],
  };
}

const runOf = (id, extra = {}) => ({
  databaseId: id,
  headSha: SHA,
  status: 'completed',
  conclusion: 'success',
  ...extra,
});

/**
 * A `gh` for the design that replaces the snapshot: the floor is read **before** the creation, so the
 * first `run list` is the floor and every later one is a poll. Each candidate answers its own matrix,
 * because the verdict stops being about one run and starts being about a set of them.
 *
 * A `run watch` answers per id — `watches[id]`, or `watch` for an id nobody named — and a `run view`
 * answers per id and per read: `views[id]` is one answer for every read of that id, or an array served
 * in order and then repeated, which is how a run that concluded while its wait was giving up is told
 * apart from one that did not.
 */
function ghFloor({ floor = [], polls = [[]], views = {}, watch = {}, watches = {}, createOk = true } = {}) {
  const calls = [];
  const reads = new Map();
  let lists = 0;

  const exec = (args) => {
    calls.push(args.join(' '));
    const [group, action] = args;

    if (group === 'pr' && action === 'create') {
      return createOk
        ? { ok: true, stdout: PR_URL, stderr: '' }
        : { ok: false, stdout: '', stderr: 'a pull request for branch "feat/open-pr" already exists' };
    }
    if (group === 'run' && action === 'list') {
      const answer = lists === 0 ? floor : polls[Math.min(lists - 1, polls.length - 1)];
      lists += 1;
      return { ok: true, stdout: JSON.stringify(answer), stderr: '' };
    }
    if (group === 'run' && action === 'watch') {
      const answer = watches[String(args[2])] ?? watch;
      return { ok: answer.ok ?? true, timedOut: answer.timedOut === true, stdout: '', stderr: '' };
    }
    if (group === 'run' && action === 'view') {
      const id = String(args[2]);
      const read = (reads.get(id) ?? 0) + 1;
      reads.set(id, read);
      const planned = views[id] ?? completedGreen();
      const answer = Array.isArray(planned) ? planned[Math.min(read - 1, planned.length - 1)] : planned;
      return { ok: true, stdout: JSON.stringify(answer), stderr: '' };
    }

    return { ok: false, stdout: '', stderr: `unexpected gh ${args.join(' ')}` };
  };

  return { exec, calls, reads };
}

/** One `run()` with the suite and the packed set green, and no waiting, whatever `gh` answers. */
async function runWith(t, exec, body = BODY, timeout = 30, extra = {}) {
  const out = capture();
  const err = capture();
  const code = await run({
    argv: argvFor(bodyFile(t, body), timeout),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
    ...extra,
  });
  return { code, out: out.text, err: err.text };
}

test('the remote read is handed min(its own ceiling, what is left), like every other child', async (t) => {
  // Two budgets, because the rule has two halves and a call that keeps only one of them passes the
  // other. At a comfortable budget the read keeps the 30s local-git ceiling a stuck `git ls-remote` is
  // bounded by — handing it the bare remainder lets a stuck read hold the ritual for the whole declared
  // ten minutes, which is what that ceiling exists to prevent. At a nearly spent budget it is cut to
  // what is left, which is the other half: a step outside the deadline is how `--timeout` becomes a
  // promise about one phase instead of about the turn.
  const handed = [];
  const remote = (options = {}) => {
    handed.push(options.timeoutMs);
    return { ok: true, sha: SHA };
  };

  let clock = 0;
  const comfortable = await runWith(t, ghFloor({ polls: [[runOf(22)]] }).exec, BODY, 600, {
    now: () => clock,
    resolveRemote: remote,
  });
  assert.equal(comfortable.code, GREEN, 'the delivery still runs to its verdict');

  const { exec } = ghFloor({ polls: [[runOf(22)]] });
  const spent = await runWith(t, exec, BODY, 60, {
    now: () => clock,
    suite: () => {
      clock += 59_500;
      return { ok: true, stdout: 'ℹ fail 0\n' };
    },
    resolveRemote: remote,
  });
  assert.equal(spent.code, GREEN, 'and again with almost none of it left');

  assert.equal(handed.length, 2, 'the remote branch is read exactly once per run');
  assert.equal(handed[0], 30_000, 'its own ceiling, at a budget with room for it');
  assert.equal(handed[1], 1_000, 'and what is left, floored at a second, when the budget is nearly spent');
});

test('a run at or below the floor can never decide the pull request', async (t) => {
  const stale = runOf(9);
  const { exec, calls } = ghFloor({ floor: [stale], polls: [[stale]] });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'the run of an earlier event is not the run of this one');
  assert.equal(calls.filter((call) => call.startsWith('run watch')).length, 0, 'it is never watched');
  assert.match(out, /appeared within 30s; this is not a failure/);
});

test('two runs of the same commit that agree are green, and both ids are printed', async (t) => {
  const first = runOf(21);
  const second = runOf(22);
  const { exec, calls } = ghFloor({ polls: [[first, second], [first, second]] });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, GREEN);
  assert.match(out, /open-pr: run 21/, 'the first id travels with the verdict');
  assert.match(out, /open-pr: run 22/, 'and so does the second');
  assert.match(out.trimEnd().split('\n').pop(), /passed$/);
  const viewed = (id) => calls.some((call) => call.startsWith(`run view ${id} `));
  assert.ok(viewed(21), 'the first matrix is read');
  assert.ok(viewed(22), 'the second matrix is read');
});

test('a red sibling is never averaged away by a green one', async (t) => {
  const first = runOf(21);
  const second = runOf(22);
  const { exec } = ghFloor({
    polls: [[first, second], [first, second]],
    views: {
      22: { status: 'completed', conclusion: 'failure', jobs: [{ name: 'test', conclusion: 'failure' }] },
    },
  });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, RED, 'one red run decides the answer, whatever its sibling says');
  assert.match(out.trimEnd().split('\n').pop(), /failed$/);
});

test('two runs with no red and no agreement are unknown', async (t) => {
  const first = runOf(21);
  const second = runOf(22);
  const { exec } = ghFloor({
    polls: [[first, second], [first, second]],
    views: { 22: { status: 'in_progress', conclusion: null, jobs: [] } },
  });

  const { code } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'a set that does not agree is not a verdict');
});

test('a set that grew and then held still is decided from the set, not abandoned at the growth', async (t) => {
  // The shape of every real pull request: `opened` and `labeled` register one poll apart, so the first
  // pair of reads disagrees. That is a third read owed, not a refusal — refusing there answers 2 always.
  const first = runOf(21);
  const second = runOf(22);
  const { exec, calls } = ghFloor({ polls: [[first], [first, second]] });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, GREEN, 'the stabilised set is the answer');
  assert.match(out, /open-pr: run 21/, 'every id of the stabilised set travels with the verdict');
  assert.match(out, /open-pr: run 22/);
  assert.match(out.trimEnd().split('\n').pop(), /passed$/);
  assert.equal(calls.filter((call) => call.startsWith('run view')).length, 2, 'and both matrices are read');
});

test('a set still changing when the budget runs out is unknown and names every id it saw', async (t) => {
  const grown = [[runOf(21)], [runOf(21), runOf(22)], [runOf(21), runOf(22)], [runOf(21), runOf(22), runOf(23)]];
  const { exec, calls } = ghFloor({ polls: grown });

  // 15s is one attempt of the 15s interval: two read-pairs, and the set is still different at the end.
  const { code, out } = await runWith(t, exec, BODY, 15);

  assert.equal(code, UNKNOWN, 'a set that never held still is a question, not an answer');
  assert.match(out, /still changing \(21, 22, 23\); this is not a failure/);
  assert.equal(calls.filter((call) => call.startsWith('run watch')).length, 0, 'nothing is watched while the set moves');
  assert.equal(calls.filter((call) => call.startsWith('run view')).length, 0, 'and nothing is judged');
});

test('two reads separated by an empty read are not consecutive agreement', async (t) => {
  // The set is seen, then the API answers nothing, then the same set again. The empty read is never half
  // of a pair, so the two sightings of 21 are not agreement and the answer is not taken from them. The
  // fourth read is empty again, so the budget ends with the set never having held still.
  const { exec, calls } = ghFloor({ polls: [[runOf(21)], [], [runOf(21)], []] });

  const { code, out } = await runWith(t, exec, BODY, 15);

  assert.equal(code, UNKNOWN, 'a set and an empty answer do not agree with each other');
  assert.match(out, /still changing \(21\); this is not a failure/);
  assert.equal(
    calls.filter((call) => call.startsWith('run list')).length,
    5,
    'the set was read again after the empty read, and still nothing agreed',
  );
  assert.equal(calls.filter((call) => call.startsWith('run watch')).length, 0, 'and nothing is watched');
  assert.equal(calls.filter((call) => call.startsWith('run view')).length, 0, 'and nothing is judged');
});

test('a red candidate survives a sibling whose watch runs out of time', async (t) => {
  // The ceiling is a fact about one candidate's wait, never about the set: a red already judged must
  // not be thrown away because the next wait gave up.
  const red = runOf(21);
  const slow = runOf(22, { status: 'in_progress', conclusion: null });
  const { exec } = ghFloor({
    polls: [[red, slow], [red, slow]],
    watches: { 22: { ok: false, timedOut: true } },
    views: {
      21: { status: 'completed', conclusion: 'failure', jobs: [{ name: 'test', conclusion: 'failure' }] },
      22: { status: 'in_progress', conclusion: null, jobs: [] },
    },
  });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, RED, 'a red run is not averaged away by a wait that gave up');
  assert.match(out.trimEnd().split('\n').pop(), /failed$/);
  assert.match(out, /pull\/42 {2}· {2}failed/);
});

test('a run whose watch ran out is read again, and its failure decides', async (t) => {
  // Giving up on the wait is not a conclusion about the run: the run may have finished, red, while the
  // wait was running out. So the read after the wait decides.
  const slow = runOf(22, { status: 'in_progress', conclusion: null });
  const { exec, calls } = ghFloor({
    polls: [[slow], [slow]],
    watches: { 22: { ok: false, timedOut: true } },
    views: { 22: { status: 'completed', conclusion: 'failure', jobs: [{ name: 'test', conclusion: 'failure' }] } },
  });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, RED, 'the read after the wait decides, and it found a failure');
  assert.match(out.trimEnd().split('\n').pop(), /failed$/);
  const watchedAt = calls.findIndex((call) => call.startsWith('run watch 22'));
  const viewedAt = calls.findIndex((call) => call.startsWith('run view 22'));
  assert.ok(watchedAt !== -1 && viewedAt > watchedAt, 'the run is read after the wait, not instead of it');
  assert.doesNotMatch(out, /did not conclude within/, 'the ceiling is not the answer: the read is');
});

test('green plus an undecided candidate is unknown and names the undecided run', async (t) => {
  const green = runOf(21);
  const slow = runOf(22, { status: 'in_progress', conclusion: null });
  const { exec } = ghFloor({
    polls: [[green, slow], [green, slow]],
    watches: { 22: { ok: false, timedOut: true } },
    views: { 22: { status: 'in_progress', conclusion: null, jobs: [] } },
  });

  const { code, out } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'green plus undecided is not green');
  assert.match(out, /open-pr: unknown — run 22 stayed undecided; this is not a failure/);
  assert.match(out.trimEnd().split('\n').pop(), /unknown$/, 'and the pull request is still named last');
});

test('a floor that cannot be read refuses before anything is created', async (t) => {
  const calls = [];
  const exec = (args) => {
    calls.push(args.join(' '));
    if (args[0] === 'run' && args[1] === 'list') {
      return { ok: false, stdout: '', stderr: 'HTTP 401: Bad credentials' };
    }
    return { ok: true, stdout: PR_URL, stderr: '' };
  };

  const { code, err } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'a floor nobody could read is not zero');
  assert.equal(calls.filter((call) => call.startsWith('pr create')).length, 0, 'nothing is created on an unknown floor');
  assert.match(err, /Bad credentials/, 'the failure names itself');
});

test('the pull request is created ready, and `pr ready` is never issued', async (t) => {
  const only = runOf(21);
  const { exec, calls } = ghFloor({ polls: [[only], [only]] });

  const { code } = await runWith(t, exec);

  assert.equal(code, GREEN);
  const created = calls.find((call) => call.startsWith('pr create'));
  assert.ok(created, 'the pull request is created');
  assert.doesNotMatch(created, /--draft/, 'a draft fires a second event for the same commit');
  assert.match(created, /--label type:docs/, 'the label still travels in the creation');
  assert.equal(calls.filter((call) => call.startsWith('pr ready')).length, 0, 'there is no second event to fire');
});

test('every gh call carries a ceiling, so a hung child cannot hold the ritual open', async (t) => {
  const first = runOf(21);
  const second = runOf(22);
  const ceilingless = [];

  const { exec } = ghFloor({ polls: [[first, second], [first, second]] });
  // A child with no ceiling does not fail, it hangs: the floor read would stop the ritual with no pull
  // request and no answer, and the only symptom is a terminal that never comes back.
  const bounded = (args, options) => {
    if (!(typeof options?.timeoutMs === 'number' && options.timeoutMs > 0)) {
      ceilingless.push(args.join(' '));
    }
    return exec(args, options);
  };

  const { code } = await runWith(t, bounded);

  assert.equal(code, GREEN);
  assert.deepEqual(ceilingless, [], 'these gh calls had no ceiling');
});

test('npm is found on PATH when npm did not start the process', async () => {
  const { npmOnPath } = await import('../scripts/open-pr.js');
  const bin = join('/usr', 'local', 'bin');
  const link = join(bin, 'npm');
  const cli = join(bin, 'npm-cli.js');

  // The Unix install: `npm` on PATH is a symlink to `npm-cli.js`. `npm_execpath` is unset when this
  // script is run directly, and the bundled CLI only exists where npm ships with the interpreter, which
  // is not how most Unix systems install it.
  const found = npmOnPath({
    env: { PATH: [bin, join('/usr', 'bin')].join(delimiter) },
    exists: (path) => path === link || path === cli,
    real: (path) => (path === link ? cli : path),
  });
  assert.deepEqual(found, [cli], 'the symlink Unix installs must resolve to a script this interpreter can run');

  // A shell shim is not a candidate: it is not a file this interpreter can execute, and resolving it
  // gives its own path back rather than a script.
  assert.deepEqual(
    npmOnPath({ env: { PATH: bin }, exists: () => true, real: () => { throw new Error('dangling link'); } }),
    [],
    'a link that resolves to nothing is not a candidate',
  );

  assert.deepEqual(npmOnPath({ env: {}, exists: () => false }), [], 'no PATH and no npm is no candidate');
});

test('a creation refused because a pull request for this head exists adopts it and reports its runs', async (t) => {
  // The second run of one delivery: the pull request exists and run 21 is the run it already fired. A
  // floor taken now is above that run, so a floor that survived the adoption would report no run at
  // all — which is the bug the adoption exists to answer.
  const only = runOf(21);
  const { exec, calls } = gh({
    created: {
      ok: false,
      stdout: '',
      stderr: 'a pull request for branch "feat/open-pr" already exists: https://github.com/MaxGB23/funky-secure/pull/41',
    },
    // The row is at this commit: the head commit is the evidence that this pull request is this
    // delivery's, so a row without it is a row nobody could adopt.
    list: { rows: [{ number: 41, url: 'https://github.com/MaxGB23/funky-secure/pull/41', headRefOid: SHA }] },
    snapshot: [only],
    runs: [only],
  });

  const { code, out, err } = await runWith(t, exec);

  assert.equal(code, GREEN, err);
  assert.equal(err, '', 'nothing failed, so nothing is written to stderr');
  assert.match(
    out,
    /open-pr: adopted https:\/\/github\.com\/MaxGB23\/funky-secure\/pull\/41 — a pull request for feat\/open-pr already existed, so none was created/,
    'a green nobody can audit is worse than no green: the adoption says so on screen',
  );
  assert.match(out, /open-pr: run 21 {2}· {2}passed/, 'the runs of the adopted pull request decide it');
  assert.match(out, /pull\/41 {2}· {2}passed/, 'and the verdict names the pull request it adopted');
  assert.ok(
    calls.some((call) => call === 'pr list --head feat/open-pr --json number,url,headRefOid'),
    'the pull request of this head and its head commit are looked up by head, never by a number someone typed',
  );
});

test('a creation that fails with no pull request for this head is red and prints what gh said', async (t) => {
  const { exec, calls } = gh({
    created: { ok: false, stdout: '', stderr: 'HTTP 403: Resource not accessible by integration (createPullRequest)' },
    // The lookup answered: this head has no pull request. "There is none" is a measurement, so the
    // creation failing is the whole answer, and it is red.
    list: { rows: [] },
  });

  const { code, out, err } = await runWith(t, exec);

  assert.equal(code, RED);
  assert.match(err, /open-pr: gh pr create failed/);
  assert.match(err, /HTTP 403: Resource not accessible by integration \(createPullRequest\)/, "the child's words travel");
  assert.ok(
    calls.some((call) => call === 'pr list --head feat/open-pr --json number,url,headRefOid'),
    'the head is looked up before the failure is called red',
  );
  assert.doesNotMatch(out, /adopted/, 'nothing was adopted, because the lookup found nothing');
  assert.doesNotMatch(out, /waiting for the runs/, 'no pull request exists, so no run can decide anything');
});

test('a lookup that answers with something that is not a list is a question, not an absence', async (t) => {
  const out = capture();
  const err = capture();
  const { exec } = gh({
    created: { ok: false, stdout: '', stderr: 'a pull request for this head already exists' },
    // The lookup succeeded as a process and answered nothing usable. Reading that as "there is no pull
    // request" would call a red on evidence nobody has: the pull request may well be there.
    list: { stdout: 'not json at all' },
  });

  const code = await run({
    argv: argvFor(bodyFile(t, BODY)),
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, UNKNOWN, 'a garbled answer is not evidence that there is no pull request');
  assert.match(err.text, /gh pr list printed something that is not JSON/);
  assert.doesNotMatch(err.text, /gh pr create failed/, 'and it is never called a red');
});

test('a creation that fails while the pull request of this head cannot be read is unknown, never red', async (t) => {
  const { exec } = gh({
    created: { ok: false, stdout: '', stderr: 'failed to create pull request' },
    // The API answered nothing, so whether a pull request for this head exists is nobody's measurement.
    list: { ok: false, stderr: 'HTTP 401: Bad credentials' },
  });

  const { code, out, err } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'an unreadable lookup is not evidence that there is no pull request');
  assert.match(err, /open-pr: unknown — the creation failed and gh pr list failed: HTTP 401: Bad credentials/);
  assert.match(err, /whether a pull request exists is unknown/, 'the message says which of the two is unknown');
  assert.match(err, /check gh pr list --head feat\/open-pr/, 'and gives the command that answers it');
  assert.doesNotMatch(err, /gh pr create failed/, 'red would report a failure nobody measured');
  assert.doesNotMatch(out, /waiting for the runs/);
});

test('an adopted pull request with no run is unknown and names the pull request it adopted', async (t) => {
  const { exec, calls } = gh({
    created: {
      ok: false,
      stdout: '',
      stderr: 'a pull request for branch "feat/open-pr" already exists: https://github.com/MaxGB23/funky-secure/pull/41',
    },
    list: { rows: [{ number: 41, url: 'https://github.com/MaxGB23/funky-secure/pull/41', headRefOid: SHA }] },
    snapshot: [],
    runs: [],
  });

  const { code, out, err } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'no run of an adopted pull request is a question, not a failure');
  assert.equal(err, '', 'an adoption that finds nothing is not a failure and says so on stdout');
  assert.match(
    out,
    /open-pr: adopted https:\/\/github\.com\/MaxGB23\/funky-secure\/pull\/41/,
    'the pull request it adopted is named before the wait',
  );
  assert.match(
    out,
    /no run of a1b2c3d4e5f60718293a4b5c6d7e8f9012345678 appeared within 30s; this is not a failure/,
  );
  assert.equal(
    calls.filter((call) => call.startsWith('pr list')).length,
    1,
    'one lookup, made because the creation failed',
  );
});

test('a creation killed at its ceiling is unknown, never an adoption', async (t) => {
  // A create that lost its answer may have created the pull request and may not have. A lookup cannot
  // tell the two apart -- a pull request this invocation created is at this commit exactly like one that
  // was already there -- so the answer is a question, and the diagnostic is the lookup itself.
  const { exec } = gh({
    created: { ok: false, stdout: '', stderr: '', timedOut: true },
    list: { rows: [{ number: 41, url: 'https://github.com/MaxGB23/funky-secure/pull/41', headRefOid: SHA }] },
    runs: [runOf(21)],
  });

  const { code, out, err } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'a creation nobody answered is not a red and not an adoption');
  assert.match(err, /gh pr create was killed at its ceiling/, 'the ceiling is named as the reason');
  assert.match(err, /whether a pull request exists cannot be told/, 'the question says what nobody can tell');
  assert.match(err, /check gh pr list --head feat\/open-pr/, 'and gives the command that answers it');
  assert.doesNotMatch(out, /adopted/, 'a lookup finding a pull request is not evidence that it is not ours');
  assert.doesNotMatch(out, /waiting for the runs/, 'its runs decide nothing here');
  assert.doesNotMatch(err, /gh pr create failed/, 'red would report a failure nobody measured');
});

test('a creation that succeeded with an unreadable URL keeps the baseline answer and is never adopted', async (t) => {
  // The creation worked and printed something this script cannot read. A pull request exists because this
  // invocation made it, so a lookup would find it at this commit and adopt the very creation that
  // succeeded -- the output would then say none was created while one was.
  const { exec, calls } = gh({
    created: { ok: true, stdout: 'warning: no URL in this answer\n', stderr: '' },
    list: { rows: [{ number: 41, url: 'https://github.com/MaxGB23/funky-secure/pull/41', headRefOid: SHA }] },
    runs: [runOf(21)],
  });

  const { code, out, err } = await runWith(t, exec);

  assert.equal(code, RED, 'the baseline for a success nobody can read is red, and it stays red');
  assert.match(err, /gh pr create failed/, "the answer that could not be read is reported in gh's own words");
  assert.match(err, /warning: no URL in this answer/);
  assert.doesNotMatch(out, /adopted/, 'a successful creation is never an adoption');
  assert.doesNotMatch(out, /none was created/, 'the output never denies a creation that succeeded');
  assert.equal(calls.filter((call) => call.startsWith('pr list')).length, 0, 'a successful creation is not looked up');
});

test('a pull request is adopted only when its head commit is the commit under test', async (t) => {
  const other = 'b'.repeat(40);
  const pullRequest = (number) => ({
    number,
    url: `https://github.com/MaxGB23/funky-secure/pull/${number}`,
  });
  const refused = { ok: false, stdout: '', stderr: 'a pull request for branch "feat/open-pr" already exists' };

  // The head has a pull request, and it is at another commit: another delivery on the same branch name.
  // Adopting it would report the runs of work this invocation did not create, so the answer is a
  // question that names what the lookup said.
  const elsewhere = gh({
    created: refused,
    list: { rows: [{ ...pullRequest(41), headRefOid: other }] },
    runs: [runOf(21)],
  });
  const first = await runWith(t, elsewhere.exec);

  assert.equal(first.code, UNKNOWN, 'a pull request at another commit is not this one and not an absence');
  assert.match(first.err, /gh pr list answered #41 at bbbbbbbb/, 'the answer is named, commit and all');
  assert.match(first.err, new RegExp(`none of them at ${SHA}`), 'and the commit nobody answered for is named');
  assert.doesNotMatch(first.out, /adopted/, 'another commit`s pull request is never adopted');
  assert.doesNotMatch(first.err, /gh pr create failed/, 'and it is never red');
  assert.equal(
    elsewhere.calls.filter((call) => call.startsWith('pr list')).length,
    1,
    'the lookup is made, because only a failed creation is adopted',
  );

  // The same head with two pull requests, one of them at this commit: that one is adopted, and the one
  // at another commit is not read at all.
  const here = gh({
    created: refused,
    list: { rows: [{ ...pullRequest(41), headRefOid: other }, { ...pullRequest(42), headRefOid: SHA }] },
    snapshot: [runOf(21)],
    runs: [runOf(21)],
  });
  const second = await runWith(t, here.exec);

  assert.equal(second.code, GREEN, second.err);
  assert.match(second.out, /adopted https:\/\/github\.com\/MaxGB23\/funky-secure\/pull\/42/, 'the row at this commit');
  assert.doesNotMatch(second.out, /pull\/41/, 'the row at another commit is never the pull request');
});

test('a lookup that answers rows no pull request can be read from is a question, not an absence', async (t) => {
  const { exec } = gh({
    created: { ok: false, stdout: '', stderr: 'failed to create pull request' },
    // A list with a row, and a row without a number or a URL is not a pull request anybody can read.
    // Reading that as "there is none" calls a red on a lookup that never answered the question.
    list: { rows: [{ title: 'a row that names no pull request' }] },
  });

  const { code, out, err } = await runWith(t, exec);

  assert.equal(code, UNKNOWN, 'an unusable row is not evidence that there is no pull request');
  assert.match(err, /gh pr list answered 1 row and none of them is a pull request with a number and a URL/);
  assert.match(err, /whether a pull request exists is unknown/);
  assert.doesNotMatch(err, /gh pr create failed/, 'red would report a failure nobody measured');
  assert.doesNotMatch(out, /waiting for the runs/);
});

test('the suggested lookup carries the repository when one was named', async (t) => {
  const repo = 'MaxGB23/funky-secure';
  const out = capture();
  const err = capture();
  const { exec, calls } = gh({
    created: { ok: false, stdout: '', stderr: 'failed to create pull request' },
    list: { ok: false, stderr: 'HTTP 401: Bad credentials' },
  });

  const code = await run({
    argv: [...argvFor(bodyFile(t, BODY)), '--repo', repo],
    suite: () => ({ ok: true, stdout: 'ℹ fail 0\n' }),
    pack: packGuard(PACK_GREEN),
    exec,
    resolveSha: () => SHA,
    resolveRemote: () => ({ ok: true, sha: SHA }),
    sleep: async () => {},
    out,
    err,
  });

  assert.equal(code, UNKNOWN);
  assert.match(
    err.text,
    new RegExp(`check gh pr list --head feat/open-pr --repo ${repo}(\\s|$)`),
    'a command without --repo asks about the default repository, not this one',
  );
  assert.ok(
    calls.some((call) => call === `pr list --head feat/open-pr --json number,url,headRefOid --repo ${repo}`),
    'the lookup itself reads the head commit, from the repository that was named',
  );
});

test('the gh helper answers both spellings of the creation option', async (t) => {
  // A test that still passes `create` must exercise the failure it writes, not the default success. The
  // old spelling was silently dropped, so such a test passed while asserting nothing about a failure.
  const refused = { ok: false, stdout: '', stderr: 'a pull request for branch "feat/open-pr" already exists' };

  const spelled = gh({ create: refused });
  assert.equal(spelled.exec(['pr', 'create']).ok, false, '`create` is the creation, not the default success');

  const { exec } = gh({ create: refused, list: { rows: [] } });
  const { code, err } = await runWith(t, exec);

  assert.equal(code, RED, 'the ritual that reads it takes the failure path');
  assert.match(err, /gh pr create failed/, 'and reports the failure the test wrote');
});

test('the suggested lookup names no repository when none was named', async (t) => {
  // The sibling of the `--repo` case: the option is additive, and a run without it must not grow a
  // repository nobody asked for -- a wrong repository in a diagnostic is worse than a bare command.
  const { exec } = gh({
    created: { ok: false, stdout: '', stderr: 'failed to create pull request' },
    list: { ok: false, stderr: 'HTTP 401: Bad credentials' },
  });

  const { code, err } = await runWith(t, exec);

  assert.equal(code, UNKNOWN);
  assert.match(err, /check gh pr list --head feat\/open-pr\n/, 'the bare command, and nothing after it');
  assert.doesNotMatch(err, /--repo/, 'no repository was named, so none is named for the reader');
});
