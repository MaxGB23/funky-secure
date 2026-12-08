import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
 * One job's block: from its header to the next job header, so an assertion about a job cannot be
 * satisfied by a line that belongs to another one.
 * @param {string} name
 * @returns {string}
 */
function jobBlock(name) {
  const lines = CI.split('\n');
  const start = lines.findIndex((line) => line === `  ${name}:`);
  assert.notEqual(start, -1, `ci.yml declares no ${name} job`);

  const end = lines.findIndex((line, index) => index > start && /^ {2}[a-z0-9-]+:$/.test(line));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/**
 * One step's block in a workflow: from its `- name:` line to the next step's, so an assertion about a
 * step cannot be satisfied by a line that belongs to another one.
 * @param {string} workflow
 * @param {string} name
 * @returns {string}
 */
function stepBlock(workflow, name) {
  const lines = workflow.split('\n');
  const start = lines.findIndex((line) => line === `      - name: ${name}`);
  assert.notEqual(start, -1, `the workflow declares no step named \`${name}\``);

  const end = lines.findIndex((line, index) => index > start && line.startsWith('      - name:'));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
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
  assert.match(job, /^ {4}timeout-minutes: 15$/m, 'the job has no ceiling, so a hung suite holds it open');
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

  // Blocking is a conclusion, not a word: `scripts/wait-for-ci.js:23` accepts only `success`, `skipped`
  // and `neutral`, and `:68` filters out every job whose conclusion is outside that set. The one key
  // that turns a failing job into a passing conclusion is `continue-on-error`, so the assertion is its
  // absence in this block -- not a second copy of the gate's logic, which would agree with the gate by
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
