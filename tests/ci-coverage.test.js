import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkMessages, parseLog, rangeFromEnv, readMessages } from '../scripts/check-commits.js';

const ROOT = join(import.meta.dirname, '..');
const CI = readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
const RELEASE = readFileSync(join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
const DRIFT = readFileSync(join(ROOT, '.github', 'workflows', 'drift.yml'), 'utf8');
const PACKAGE = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

/** The Active LTS at the time this policy was written; bumped deliberately, like an action pin. */
const ACTIVE_LTS = '24';

/** The two platforms the product branches on. `test-macos` adds a darwin∧arm64 leg that branches nothing. */
const PLATFORMS = ['ubuntu-24.04', 'windows-2025'];

/** The binary extensions marked in `.gitattributes`. */
const BINARY_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'woff', 'woff2', 'pdf', 'zip'];

/** The drift leg's gate step, by the name `drift.yml` gives it: the block the gate contract is read from. */
const GATE_STEP = 'the release gate, in the order `prepublishOnly` runs it';

/** The drift leg's suite guard step: the three assertions `ci.yml`'s `test-macos` leg already carries. */
const SUITE_GUARD_STEP = 'the leg ran the suite it claims';

test('every text file is checked out with LF on every platform', () => {
  const attributes = readFileSync(join(ROOT, '.gitattributes'), 'utf8');

  assert.match(
    attributes,
    /^\* text=auto eol=lf$/m,
    'without this line a CRLF checkout fails the golden gate for a reason that is not the code',
  );
});

test('the binary extensions the package may ship are marked binary', () => {
  const attributes = readFileSync(join(ROOT, '.gitattributes'), 'utf8');

  for (const extension of BINARY_EXTENSIONS) {
    assert.ok(
      attributes.includes(`*.${extension} binary`),
      `.${extension} is not marked binary, so git would normalise it as text`,
    );
  }
});

test('the suite runs on the two platforms the code branches on, by exact image label', () => {
  for (const label of PLATFORMS) {
    assert.ok(CI.includes(label), `CI never runs on ${label}, so its code path is not gated`);
  }

  // Anchored to a job key's own indentation, for the same reason as the `continue-on-error` case below: an
  // unanchored copy is satisfied by a comment that mentions the label it warns against.
  assert.doesNotMatch(
    CI,
    /^ {4}runs-on: \S*-latest$/m,
    'a floating runner label lets the vendor migrate the image under us',
  );
});

test('the suite runs at the Node floor the package declares and at the Active LTS', () => {
  const floor = />=(\d+)/.exec(PACKAGE.engines.node)?.[1];
  assert.ok(floor, 'package.json declares no engines.node floor');

  const declared = /node:\s*\[([^\]]+)\]/.exec(CI);
  assert.ok(declared, 'CI declares no node matrix');
  const versions = declared[1].split(',').map((version) => version.trim());

  assert.ok(versions.includes(floor), `CI never runs the declared floor ${floor}: ${versions.join(', ')}`);
  assert.ok(
    versions.includes(ACTIVE_LTS),
    `CI never runs the Active LTS ${ACTIVE_LTS}: ${versions.join(', ')}`,
  );
  assert.ok(
    !versions.includes('20'),
    'an end-of-life line is not a promise this package can keep, so it is not in the matrix',
  );
});

test('every workflow fetches the newest patch of its runtime line', () => {
  for (const [name, text] of [
    ['ci.yml', CI],
    ['release.yml', RELEASE],
    ['drift.yml', DRIFT],
  ]) {
    assert.match(
      text,
      /^\s+check-latest: true$/m,
      `${name} does not set check-latest, so setup-node may use the patch cached in the image`,
    );
  }
});

/**
 * The gate as a newer machine runs it (S2). `prepublishOnly` is the sequence, in its order, so the leg
 * cannot test a subset and call it the gate; and the tools float on purpose there, because the one thing
 * this job must not do is pin what tomorrow will differ from. Measured: npm 12.2.3 packed a map where
 * npm 11 packed an array, and every workflow in this repository was green through it.
 */
test('a leg runs the whole gate on the newest npm and pnpm, so upstream drift fails a pull request', () => {
  // Derived from `prepublishOnly`, never from a remembered list: the five literals that used to stand here
  // stayed green after a command joined the gate, which is exactly the drift this job exists to catch.
  const gate = String(PACKAGE.scripts?.prepublishOnly ?? '')
    .split('&&')
    .map((command) => command.trim())
    .filter(Boolean);
  assert.ok(gate.length > 0, 'package.json runs no prepublishOnly sequence, so there is no gate to mirror');

  // Scoped to the gate step's own block: the sweep used to read the whole file, which now also holds a
  // guard step whose `node -e` floor is a ten-space `node` line that is not a gate command. A whole-file
  // sweep cannot tell the two steps apart, and re-indenting the guard step would hide that, not fix it.
  const leg = stepBlock(DRIFT, GATE_STEP);

  // The stem is the line up to its first shell operator, so the capture suffix maps to its command
  // (`node --test > suite.log 2>&1 || status=$?` -> `node --test`) while a changed argument maps to
  // nothing: `node --test-x` and `node scripts/pack-smoke.js --flag` are not the gate commands they
  // resemble. Both directions are asserted, because a filter that drops what it cannot map proves
  // neither: every such line has to map, and every gate command has to own exactly one line.
  const executed = [...leg.matchAll(/^ {10}(node .+)$/gm)].map((match) => ({
    line: match[1],
    stem: match[1].split(/\s+[>|]/)[0],
  }));

  for (const { line, stem } of executed) {
    assert.ok(
      gate.includes(stem),
      `the drift leg runs \`${line}\`, whose command \`${stem}\` the gate does not run: a capture is allowed, a changed argument is not`,
    );
  }

  // Order is not compared: today's lines follow `prepublishOnly`, and a workflow is not where that order
  // is enforced. Ownership is: a command the gate runs twice, or not at all, fails here.
  for (const command of gate) {
    const owners = executed.filter((entry) => entry.stem === command);
    assert.equal(
      owners.length,
      1,
      owners.length === 0
        ? `the drift leg does not run \`${command}\`, which the gate does`
        : `the drift leg runs \`${command}\` ${owners.length} times, and the gate runs it once`,
    );
  }

  assert.match(
    DRIFT,
    /^\s+export npm_execpath="\$\(npm root -g\)\/npm\/bin\/npm-cli\.js"$/m,
    'the drift leg must export npm_execpath: a bare `node` leaves it unset, and both guards resolve it before PATH',
  );

  assert.match(
    DRIFT,
    /^\s+npm install --global npm@latest pnpm@latest$/m,
    'the drift leg must install the newest tools, which is the only reason it exists',
  );
  assert.match(DRIFT, /^\s+schedule:/m, 'the drift leg must run on a schedule, not only in a pull request');
  assert.doesNotMatch(DRIFT, /npm@\^?\d+\.\d+\.\d+/, 'the drift leg pins nothing: a pin is what the release does');
});

test('the drift leg captures the suite and carries its exit code, so a red suite fails it', () => {
  // A leg that runs the suite without capturing it cannot tell a suite that ran from one that reported
  // nothing. The capture alone is not enough either: `||` leaves the compound at `0` and `bash -e` never
  // propagates what it swallowed, so the carrier line is what makes the step exit with the suite's code.
  const leg = stepBlock(DRIFT, GATE_STEP).split('\n');
  const suite = leg.findIndex((line) => /^ {10}node --test\b/.test(line));
  assert.notEqual(suite, -1, `the gate step runs no \`node --test\` line: ${GATE_STEP}`);

  assert.match(
    leg[suite],
    /^ {10}node --test > suite\.log 2>&1 \|\| status=\$\?$/,
    'the suite is not written to suite.log with its exit code kept, so the leg cannot tell a suite that ran from one that reported nothing',
  );

  const carrier = '          [ -z "${status:-}" ] || exit "${status}"';
  const carrierAt = leg.indexOf(carrier);
  assert.notEqual(
    carrierAt,
    -1,
    'the gate step carries no `[ -z "${status:-}" ] || exit "${status}"` line, so a red suite leaves the step at 0',
  );
  assert.ok(carrierAt > suite, 'the carrier runs before the suite line it is meant to carry');

  // Before the next gate command: a carrier further down would let the rest of the gate run on a suite
  // that has already failed, and the step would still exit 0.
  const next = leg.findIndex((line, index) => index > suite && /^ {10}node /.test(line));
  assert.notEqual(next, -1, 'the gate step runs no command after `node --test`');
  assert.ok(carrierAt < next, 'the carrier does not sit between the suite line and the next gate command');
});

test('both legs carry the same three suite assertions, read out of ci.yml instead of retyped', () => {
  // A leg that runs the suite and asserts nothing about it claims more than it measured. The three
  // assertions are read out of the macOS leg rather than copied into this file: a copy here would agree
  // with itself while the two workflows drifted apart, which is the defect this case exists to prevent.
  const macos = jobBlock('test-macos');
  const assertions = macos
    .slice(macos.indexOf('The leg ran the suite it claims'))
    .split('\n')
    .filter((line) => /^ {10}(?:grep -qx |if grep -q |node -e )/.test(line));
  assert.equal(
    assertions.length,
    3,
    'the macOS leg does not carry the three suite assertions this test reads from it',
  );

  const leg = stepBlock(DRIFT, SUITE_GUARD_STEP).split('\n');
  for (const assertion of assertions) {
    assert.ok(
      leg.includes(assertion),
      `the drift leg's guard step does not carry ci.yml's \`${assertion.trim()}\`, so the two legs have drifted apart`,
    );
  }

  assert.ok(
    DRIFT.indexOf(`- name: ${GATE_STEP}`) < DRIFT.indexOf(`- name: ${SUITE_GUARD_STEP}`),
    'the guard step runs before the gate it guards, so it would assert a log that does not exist yet',
  );
});

test('every action is pinned by full commit sha and says which release it is', () => {
  for (const [name, text] of [
    ['ci.yml', CI],
    ['release.yml', RELEASE],
    ['drift.yml', DRIFT],
  ]) {
    const uses = [...text.matchAll(/uses:\s*(\S+)/g)].map((match) => match[1]);
    assert.ok(uses.length > 0, `${name} uses no action`);

    for (const value of uses) {
      assert.match(value, /^[^@\s]+@[0-9a-f]{40}$/, `${name}: ${value} is not pinned to a commit sha`);
      assert.ok(
        text.includes(`${value} # v`),
        `${name}: ${value} carries no trailing release comment, so the pin cannot be reviewed`,
      );
    }
  }
});

test('the policy reads the labels the pull request has now, not the ones the event carried', () => {
  // The payload is a snapshot taken before the label is queryable: on #233 the `opened` run read
  // PR_LABELS empty and failed with "no type:* label" while the `labeled` run of the same commit read it
  // filled. A draft used to hide that, because this job skips a draft; a pull request that is ready from
  // birth has no such guard, so the job has to resolve the labels itself.
  assert.doesNotMatch(
    CI,
    /^ {10,12}PR_LABELS: \$\{\{ join\(github\.event\.pull_request\.labels/m,
    'PR_LABELS still comes from the event payload, which can be empty on a labelled pull request',
  );

  assert.match(
    CI,
    /gh pr view [^\n]*--json labels/,
    'nothing in ci.yml reads the labels the pull request has now',
  );

  assert.match(
    CI,
    /PR_LABELS:\s*\$\{\{\s*steps\.[\w-]+\.outputs\./,
    'PR_LABELS is not fed from the step that resolves it',
  );

  // The same rule this repository applies to every `gh` child in `open-pr.js`: a child with no ceiling
  // does not fail, it hangs, and the job would sit there until the runner gives up hours later.
  assert.match(
    CI,
    /timeout \d+ gh pr view/,
    'the live label read has no ceiling, so a hung gh holds the job open',
  );
});

/**
 * A job header: the key at the indentation jobs are declared at. Matched a line at a time and over a whole block,
 * so one definition serves both the boundary search and an assertion that a block stayed inside its own job.
 */
const JOB_HEADER = /^ {2}[a-z0-9-]+:$/m;

/** A step marker: the list item at the indentation this workflow declares its steps at. */
const STEP_MARKER = /^ {6}- /;

/**
 * One job's block: from its header to the next job header, so an assertion about a job cannot be
 * satisfied by a line that belongs to another one.
 * @param {string} name
 * @returns {string}
 */
function jobBlock(name) {
  const lines = CI.split('\n');
  const start = lines.findIndex((line) => line === `  ${name}:`);
  assert.notEqual(start, -1, `ci.yml declares no ${name} job`);

  const end = lines.findIndex((line, index) => index > start && JOB_HEADER.test(line));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/**
 * One list item's block in a workflow: from its own line to the next step marker or the next job header,
 * whichever comes first, so an assertion about a step cannot be satisfied by a line that belongs to
 * another one — including a job below it, which is what a block ending only at the next `- name:` swallowed.
 * @param {string[]} lines
 * @param {number} start
 * @returns {string}
 */
function blockAt(lines, start) {
  const end = lines.findIndex(
    (line, index) => index > start && (STEP_MARKER.test(line) || JOB_HEADER.test(line)),
  );
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/**
 * One step's block in a workflow: from its `- name:` line to the next step or job, so an assertion about a
 * step cannot be satisfied by a line that belongs to another one.
 * @param {string} workflow
 * @param {string} name
 * @returns {string}
 */
function stepBlock(workflow, name) {
  const lines = workflow.split('\n');
  const start = lines.findIndex((line) => line === `      - name: ${name}`);
  assert.notEqual(start, -1, `the workflow declares no step named \`${name}\``);

  return blockAt(lines, start);
}

test('the runtime claims are measured on a runner, by a job that declares the permission it proves', () => {
  const job = jobBlock('runtime-claims');

  assert.match(job, /^ {4}runs-on: ubuntu-24\.04$/m, 'the runtime claims need the runner they claim');
  assert.match(
    job,
    /^ {4}permissions:\n {6}contents: read$/m,
    'the job does not declare contents: read itself, so the claim it measures is not the one a reviewer reads',
  );
});

test('only the step that needs the token is guarded, and the job says which context it measured', () => {
  const job = jobBlock('runtime-claims');

  // A job-level guard skipped every claim on a fork, including the two that touch no token: a fork pull
  // request that broke `files` went unmeasured, and the skip was indistinguishable from a disabled job.
  assert.doesNotMatch(job, /^ {4}if:/m, 'a job-level guard skips the claims that never needed the token');
  assert.match(job, /^ {4}timeout-minutes: \d+$/m, 'the job has no ceiling, so a stalled network holds it open');

  const guard = "if: github.event_name == 'push' || github.event.pull_request.head.repo.full_name == github.repository";
  const step = job.slice(job.indexOf('the 403 for a contents'), job.indexOf('scripts/probe-permissions.js'));
  assert.ok(step.includes(guard), 'the 403 step is not guarded, so a fork pull request would measure the platform');

  const print = job.slice(job.indexOf('which context this job measured'), job.indexOf('the 403 for a contents'));
  assert.ok(
    print.includes('not measured: a pull request from a fork'),
    'nothing prints why a fork run measures less, so the skip is silent',
  );
});

test('every runtime claim is a step a deleted line fails', () => {
  const job = jobBlock('runtime-claims');

  assert.match(job, /^ +run: node scripts\/probe-permissions\.js$/m, 'the 403 probe is not a step');
  assert.match(
    job,
    /^ +GH_TOKEN: \$\{\{ github\.token \}\}$/m,
    'the probe step is handed no token, so it would measure a missing credential instead of the permission',
  );

  // The other two rows `docs/validation.md` carried as not verified, pinned the same way: a claim with
  // no step is a claim nobody measures, and a step nothing asserts is one line away from disappearing.
  assert.match(
    job,
    /^ +run: node scripts\/pack-smoke\.js$/m,
    'the packed artifact is never installed and run in CI, so `files` can fail where no test can see it',
  );
  assert.match(
    job,
    /^ +run: node scripts\/probe-remediation\.js$/m,
    'the remediation commands are never run in CI, so their effect is still only their shape',
  );

  // The remediation probe runs pnpm itself, and the job declares no other reason to have it: an
  // answering pnpm is what the claim is measured with, never the one the runner image happens to carry.
  assert.match(
    job,
    /uses: pnpm\/action-setup@[0-9a-f]{40} # v\d/,
    'the remediation probe would measure whatever pnpm the image carries, or none at all',
  );
});

test('the remediation probe also runs where cmd is the shell, not only where sh is', () => {
  // Every printed command is quoted for `cmd`, `bash` and `sh` (0042). On the Ubuntu job above the
  // probe executes them with the one shell family that always read the old spelling, so a green there
  // said nothing about the reader whose paste failed: the field round that started this reported exactly
  // that failure from `cmd`. The Windows leg is the job that can fail for it.
  const job = jobBlock('runtime-claims-windows');

  assert.match(
    job,
    /^ {4}runs-on: windows-2025$/m,
    'the leg that measures `cmd` does not run on the platform whose shell failed',
  );
  assert.match(
    job,
    /^ +run: node scripts\/probe-remediation\.js$/m,
    'the Windows leg runs no probe, so the printed commands are still only executed by `sh`',
  );
  assert.match(
    job,
    /uses: pnpm\/action-setup@[0-9a-f]{40} # v\d/,
    'the Windows leg would measure whatever pnpm the image carries, or none at all',
  );
  assert.match(
    job,
    /^ {10}version: 12\.3\.4$/m,
    'the Windows leg does not ask for the pnpm version this repository pins',
  );
  assert.match(job, /^ {4}timeout-minutes: \d+$/m, 'the job has no ceiling, so a hung probe holds it open');
});

test('the macOS leg is the shape the record claims: arm64, blocking, and three guards', () => {
  // A structural guard whose subject is the workflow, so it passes on arrival: its RED is the workflow
  // losing a guard, not a change to this file. I-99 claims the leg asserts the suite's own fail count,
  // that skip text and a floor on `tests`, and until this test nothing read `test-macos` at all, so each
  // of the three was one deleted line away from describing a leg that measured less.
  const job = jobBlock('test-macos');

  assert.match(job, /^ {4}runs-on: macos-26$/m, 'the leg does not run on the arm64 image the record names');
  // The ceiling is 30 minutes, not 15: both cancellations of this leg ended 902 s after creation with
  // zero steps executed against the 900 s of 15 minutes, because a queued job on `macos-26` waits for a
  // runner before any step starts (`I-127`). The worst queue measured over 40 runs was 606 s and the
  // longest run 52 s, so 900 s did not carry the queue and 1800 s covers their 658 s sum.
  assert.match(
    job,
    /^ {4}timeout-minutes: 30$/m,
    'the ceiling must carry the measured queue (606 s + 52 s = 658 s) and not cancel a queued leg at 900 s (I-127)',
  );
  assert.match(job, /^ {10}node-version: 24$/m, 'the leg does not run the Active LTS');

  assert.match(
    job,
    /^ {10}grep -qx 'ℹ fail 0' suite\.log$/m,
    "the leg does not assert the suite's own fail count",
  );
  assert.match(
    job,
    /^ {10}if grep -q 'pnpm did not answer' suite\.log; then$/m,
    'the leg no longer catches a pnpm-gated case that skipped while pnpm answered',
  );
  // Both needles are anchored to the line's own indentation, like the guards above: an unanchored copy
  // is satisfied by the commented-out shell of a guard, which reads like a leg that measures and is not.
  assert.match(
    job,
    /^ {10}node -e 'const m=\/\^ℹ tests \(\\d\+\)\$\/m\.exec\(/m,
    'the `tests` floor does not read the suite total, so a leg that ran nothing would pass',
  );
  assert.match(
    job,
    /^ {10}node -e '[^\n]*Number\(m\[1\]\)<1000/m,
    'the `tests` guard lost its floor, so only the presence of a total is asserted',
  );

  // Blocking is a conclusion, not a word: `scripts/wait-for-ci.js` accepts only `success`, `skipped`
  // and `neutral` as a job conclusion, and nothing outside that set lets the run pass — a failure fails
  // the gate and an unanswered state leaves it unknown (`B33`, `I-126`). The one key that turns a
  // failing job into a passing conclusion is `continue-on-error`, so the assertion is its absence in
  // this block -- not a second copy of the gate's logic, which would agree with the gate by
  // construction and prove nothing about the workflow.
  // A prose mention is not a setting. The pattern is anchored to a key's own indentation, so a comment
  // explaining why the key is absent satisfies this case instead of failing it, while a real key — at job
  // level or inside a step — still trips it.
  assert.doesNotMatch(
    job,
    /^ {4,10}continue-on-error:/m,
    'a `continue-on-error` turns the leg into a warning, so the conclusion the delivery gate reads is a pass',
  );
});

/// The commit-message check (`S3`, `S5` of `odd/tasks/what-no-gate-sees.md`, `I-121`). A commit message is not
/// the tree, so the tree gate cannot read it, and the account a capture carried lives longest there: indexed,
/// public and permanent. The check is a script the `pr-policy` job runs over the range's history, and the
/// fixtures below are assembled from parts at run time, the shape the tree gate's own fixtures use (`S4`): this
/// file is tracked, so a path written out whole would redden the gate it is about.

/** The segment a failing fixture carries. Asserted absent from every message: a check that prints it publishes it. */
const MESSAGE_SEGMENT = 'acct';

/** A home path that is not a placeholder, assembled a piece at a time. */
const MESSAGE_PATH = ['C:', '\\', 'Users', '\\', MESSAGE_SEGMENT, '\\', 'AppData'].join('');

/** The same path with the placeholder the cure writes. */
const MESSAGE_PLACEHOLDER = ['C:', '\\', 'Users', '\\', '<user>', '\\', 'AppData'].join('');

const CHECK_COMMITS = join(ROOT, 'scripts', 'check-commits.js');

/** A throwaway repository in the OS temp directory, removed when the test ends. */
function repository(t) {
  const directory = mkdtempSync(join(tmpdir(), 'check-commits-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const init = spawnSync('git', ['init', '--quiet'], { cwd: directory, encoding: 'utf8' });
  assert.equal(init.status, 0, `git init did not answer in ${directory}: ${init.stderr}`);
  return directory;
}

/** One empty commit carrying `message`, in a repository no fixture declares a user for. */
function commit(directory, message) {
  const result = spawnSync(
    'git',
    [
      '-c', 'user.name=fixture',
      '-c', 'user.email=fixture@example.invalid',
      'commit', '--allow-empty', '--quiet', '-m', message,
    ],
    { cwd: directory, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, `git commit did not answer: ${result.stderr}`);
  return spawnSync('git', ['rev-parse', 'HEAD'], { cwd: directory, encoding: 'utf8' }).stdout.trim();
}

/** The check as the workflow runs it: a child of `node`, in the repository under test. */
function checked(directory, env) {
  return spawnSync(process.execPath, [CHECK_COMMITS], {
    cwd: directory,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...env },
  });
}

test('the range is the pair the workflow hands over, and HEAD when it hands over none', () => {
  assert.equal(rangeFromEnv({}), 'HEAD');
  assert.equal(rangeFromEnv({ PR_HEAD: 'abc' }), 'abc');
  assert.equal(rangeFromEnv({ PR_BASE: 'base', PR_HEAD: 'head' }), 'base..head');
  assert.equal(
    rangeFromEnv({ PR_BASE: 'base' }),
    'base..HEAD',
    'a base with no head measures the commits after the base up to what was checked out',
  );
});

/**
 * `git log --format=%x00%H%x00%B` as `git log` prints it: a sentinel, the full sha, a sentinel, the raw message,
 * and the newline git appends after every record. `ending` is the line ending the message was written with, so one
 * fixture shape serves both the platform it was typed on and the one it is read on.
 * @param {[string, string[]][]} records
 * @param {string} [ending]
 * @returns {string}
 */
function logOf(records, ending = '\n') {
  return records.map(([sha, lines]) => `\0${sha}\0${lines.join(ending)}${ending}\n`).join('');
}

test('every offending message line is reported with its commit and its line, and never the segment', () => {
  const first = 'a'.repeat(40);
  const second = 'b'.repeat(40);
  const log = logOf([
    [first, ['docs: a clean subject', '', MESSAGE_PATH]],
    [second, [`feat: ${MESSAGE_PATH}`]],
  ]);

  const { ok, problems } = checkMessages(parseLog(log));

  assert.equal(ok, false);
  assert.equal(problems.length, 2, `expected one problem per offending line, got: ${problems.join(' | ')}`);
  assert.match(problems[0], new RegExp(`^${first.slice(0, 7)} line 3: `), 'the body line is not located');
  assert.match(problems[1], new RegExp(`^${second.slice(0, 7)} line 1: `), 'a subject is a message line too');
  assert.match(problems.join('\n'), /write <user>/, 'the problem does not name the cure (S5)');
  assert.doesNotMatch(
    problems.join('\n'),
    new RegExp(MESSAGE_SEGMENT),
    'the problem printed the segment: a check that echoes the account has published it a second time (S5)',
  );
});

test('a message whose home directory is the placeholder is not a problem', () => {
  const log = logOf([['c'.repeat(40), [`docs: the capture writes ${MESSAGE_PLACEHOLDER} in the file`]]]);
  assert.deepEqual(checkMessages(parseLog(log)), { ok: true, problems: [] });
});

test('a message written on Windows is read as its lines, so a redacted paste that ends one is still an offence', () => {
  // A redacted paste that reaches the end of its line has no byte after it to say where the segment stopped,
  // which is why `docs/testing.md` refuses it. A carriage return left on the line is a byte after it, and it
  // would hide exactly that offence on the platform the paste was made on.
  const sha = 'd'.repeat(40);
  const redacted = ['C:', '\\', 'Users', '\\', '<user>'].join('');
  const log = logOf([[sha, ['docs: the capture', '', `Pasted: ${redacted}`]]], '\r\n');

  const { ok, problems } = checkMessages(parseLog(log));

  assert.equal(ok, false, 'a CRLF message whose line ends on the placeholder was read as clean');
  assert.equal(problems.length, 1, `expected only the home-path problem, got: ${problems.join(' | ')}`);
  assert.match(problems[0], new RegExp(`^${sha.slice(0, 7)} line 3: `), 'the line is not located');
  assert.match(problems[0], /reaches the end of the line: yes/);
});

test('a message quoting a full sha on its own line stays one commit, and the red names the right one', (t) => {
  // Records are delimited by a sentinel, never by a line that looks like a header. A body quoting a full sha on a
  // line of its own, with the pasted path below it, used to start a phantom commit named by the quote: the red
  // pointed at a commit that carries none of that text and at the wrong line of the wrong message.
  const directory = repository(t);
  commit(directory, 'docs: a clean message');
  const quoted = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: directory, encoding: 'utf8' }).stdout.trim();
  const sha = commit(directory, `docs: the capture\n\n${quoted}\n\n${MESSAGE_PATH}`);

  const result = checked(directory, { PR_HEAD: 'HEAD' });

  assert.equal(result.status, 1, `expected the check to refuse:\n${result.stdout}${result.stderr}`);
  assert.match(
    result.stderr,
    new RegExp(`^check-commits: ${sha.slice(0, 7)} line 5: `, 'm'),
    'the path below the quoted sha is not located on the commit that carries it',
  );
  assert.doesNotMatch(
    result.stderr,
    new RegExp(`^check-commits: ${quoted.slice(0, 7)} `, 'm'),
    'the red names the commit the quote refers to, which carries none of this text',
  );
  assert.equal(result.stderr.match(/^check-commits: .* line \d+: /gm)?.length, 1, 'one line offends, so one problem');
});

test('a git that cannot answer is a problem, never an empty list', () => {
  const read = readMessages('base..HEAD', {
    spawn: () => ({ status: 128, stdout: '', stderr: 'fatal: bad revision\n' }),
  });

  assert.equal(read.ok, false, 'a git that refused was answered as if the range held no commits');
  assert.match(read.problem, /bad revision/, 'the problem does not carry what git printed, so nobody can act on it');
});

test('a planted path in a commit message fails the check, at its commit and line', (t) => {
  const directory = repository(t);
  const sha = commit(directory, `docs: the capture\n\n${MESSAGE_PATH}`);

  const result = checked(directory, { PR_HEAD: 'HEAD' });

  assert.equal(result.status, 1, `expected the check to refuse:\n${result.stdout}${result.stderr}`);
  assert.equal(result.stdout, '', 'the check answers on stderr and by exit code, never on a stream a caller parses as data');
  assert.match(
    result.stderr,
    new RegExp(`^check-commits: ${sha.slice(0, 7)} line 3: a home directory that is not a placeholder`, 'm'),
    'the red does not name the commit and the line the path sits on',
  );
  assert.doesNotMatch(result.stderr, new RegExp(MESSAGE_SEGMENT), 'the message printed the segment (S5)');
  assert.match(result.stderr, /git rebase -i/, 'the red carries no cure, so a contributor is stopped by it');
});

test('a committed placeholder passes, and the check says what it compared', (t) => {
  const directory = repository(t);
  commit(directory, `docs: the capture writes ${MESSAGE_PLACEHOLDER} in the file`);

  const result = checked(directory, { PR_HEAD: 'HEAD' });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /^check-commits: 1 commit message\(s\) in HEAD carry no home path$/m);
});

test('a range git cannot read fails the job instead of answering as if there were no commits', (t) => {
  const directory = repository(t);
  commit(directory, 'docs: a clean message');

  const result = checked(directory, { PR_BASE: 'a'.repeat(40), PR_HEAD: 'HEAD' });

  assert.equal(
    result.status,
    2,
    `a range that could not be read must fail the job, not answer with an empty list:\n${result.stdout}${result.stderr}`,
  );
  assert.match(result.stderr, /^check-commits: cannot read /m);
  assert.doesNotMatch(
    result.stdout,
    /carry no home path/,
    'the check answered as if the range held no commits, which is the failure this rule exists for',
  );
});

test('the message check runs over full history on a pull request, and on a push to the default branch', () => {
  const job = jobBlock('pr-policy');

  // The checkout's depth is the first thing a future edit loses, and it is what makes the range readable at
  // all: a shallow clone holds one commit, so `base.sha..HEAD` fails or measures nothing and the step would be
  // green over zero messages.
  const lines = job.split('\n');
  const checkout = lines.findIndex((line) => /^ {6}- uses: actions\/checkout@[0-9a-f]{40} # v/.test(line));
  assert.notEqual(checkout, -1, 'the pr-policy job does not check the repository out');
  // Scoped to the checkout step's own block, never a window of lines below it: a window is satisfied by the
  // same key set on the step that follows, and `fetch-depth` under `setup-node` fetches nothing.
  assert.match(
    blockAt(lines, checkout),
    /^ {10}fetch-depth: 0$/m,
    'the pr-policy checkout is shallow, so the message check measures one commit or none',
  );

  // Both steps, by name, read through `stepBlock`: an assertion over the whole job cannot tell one step from
  // another, and the two ranges are the two cases the check exists for.
  const pullRequest = stepBlock(CI, 'the commit messages of the pull request');
  assert.match(pullRequest, /^ {10}PR_BASE: \$\{\{ github\.event\.pull_request\.base\.sha \}\}$/m);
  assert.match(pullRequest, /^ {10}PR_HEAD: \$\{\{ github\.sha \}\}$/m);
  assert.match(pullRequest, /^ {8}run: node scripts\/check-commits\.js$/m);
  assert.match(pullRequest, /^ {8}if: github\.event_name == 'pull_request'$/m);

  const push = stepBlock(CI, 'the commit messages of a push');
  assert.match(push, /^ {10}PR_BASE: \$\{\{ github\.event\.before \}\}$/m);
  assert.match(push, /^ {10}PR_HEAD: \$\{\{ github\.sha \}\}$/m);
  assert.match(push, /^ {8}run: node scripts\/check-commits\.js$/m);
  assert.match(push, /^ {8}if: github\.event_name == 'push'$/m);

  // A step inside a job that never runs on a push can never see one, and a direct push to `main` is exactly
  // the case this step exists for: it skips the whole pull request policy otherwise.
  assert.match(
    job,
    /^ {4}if: github\.event_name == 'push' \|\| /m,
    'the job is guarded to pull request events, so its push step is unreachable',
  );

  // The policy reads a body, labels and a branch that a push does not carry: left unguarded it would fail on
  // push for a reason that is not the message, and the red would name the wrong finding.
  assert.match(
    stepBlock(CI, 'pull request policy'),
    /^ {8}if: github\.event_name == 'pull_request'$/m,
    'the pull request policy runs on a push, where it has no body and no labels to read',
  );

  // The label read is load-bearing for the same reason and on its own: the job runs on a push now, and a push
  // carries no pull request number, so an unguarded `gh pr view ""` fails every direct push to `main`.
  assert.match(
    stepBlock(CI, 'the labels the pull request has now'),
    /^ {8}if: github\.event_name == 'pull_request'$/m,
    'the labels step runs on a push, where the pull request number it reads does not exist',
  );

  // This is the job's last step, and `stepBlock` ends at the job's own edge as well as at the next step: a block
  // that ran into `runtime-claims` would let another job's lines satisfy an assertion about this one.
  assert.doesNotMatch(push, JOB_HEADER, 'the step block ran past its job, into the job below it');
});
