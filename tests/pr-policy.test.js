import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import assert from 'node:assert/strict';

import { checkPolicy, payloadFromEnv, run } from '../scripts/check-pr-policy.js';

const GOOD = {
  body: 'Closes #7\n\nJudged-J2: not-applicable: the fixture states the field\n\n## Summary\n- add the golden reports\n',
  labels: ['type:feature', 'status:approved'],
  headRef: 'feat/golden-reports',
};

function capture() {
  return {
    text: '',
    write(chunk) {
      this.text += chunk;
      return true;
    },
  };
}

test('accepts a pull request that links its issue, carries one type label and names its branch', () => {
  assert.deepEqual(checkPolicy(GOOD), { ok: true, problems: [] });
  assert.equal(checkPolicy({ ...GOOD, body: 'Refs #12\n\nJudged-J2: not-applicable: the fixture states the field' }).ok, true, 'a non-closing reference is allowed');
});

test('rejects a body that links no issue', () => {
  const { ok, problems } = checkPolicy({ ...GOOD, body: '## Summary\n- something' });

  assert.equal(ok, false);
  assert.match(problems[0], /does not link an issue/);
});

test('rejects a body that states no J2, because a checkpoint that is not named is skipped', () => {
  // The 0.16.0 batch shipped two claim-bearing pull requests whose blind round had never run: the
  // checkpoints lived in the plan's table and in nobody's working list, so nothing was pending and
  // nothing blocked. A line in the body is the cheapest thing that cannot be forgotten, and it
  // forces the decision even when the decision is `not-applicable`.
  const body = 'Closes #7\n\n## Summary\n- add the golden reports\n';
  const { ok, problems } = checkPolicy({ ...GOOD, body });

  assert.equal(ok, false);
  assert.match(problems[0], /does not state its J2 round/);
});

test('accepts either a round or a reason, and neither an empty field nor a mention in prose', () => {
  assert.equal(checkPolicy({ ...GOOD, body: 'Closes #7\n\nJudged-J2: J2 round over #612, two instruments\n' }).ok, true);
  assert.equal(checkPolicy({ ...GOOD, body: 'Closes #7\n\nJudged-J2: not-applicable: prose only, no claims\n' }).ok, true);
  assert.equal(
    checkPolicy({ ...GOOD, body: 'Closes #7\n\nJudged-J2:\n' }).ok,
    false,
    'the field with no value is a skipped checkpoint wearing its name',
  );
  assert.equal(
    checkPolicy({ ...GOOD, body: 'Closes #7\n\nthe J2 round was skipped\n' }).ok,
    false,
    'talking about the checkpoint is not stating it',
  );
});

test('rejects zero or two type labels, never guessing which one is right', () => {
  assert.match(checkPolicy({ ...GOOD, labels: ['status:approved'] }).problems[0], /no type:\* label/);
  assert.match(
    checkPolicy({ ...GOOD, labels: ['type:feature', 'type:bug'] }).problems[0],
    /2 type:\* labels \(type:feature, type:bug\)/,
  );
});

test('rejects a branch that does not follow type/description', () => {
  for (const headRef of ['golden-reports', 'Feature/Goldens', 'feat/', 'feat/Has Spaces']) {
    assert.equal(checkPolicy({ ...GOOD, headRef }).ok, false, `expected ${headRef} to be rejected`);
  }
});

test('the command reports every problem at once and exits 1', () => {
  const stdout = capture();
  const stderr = capture();
  const code = run({ PR_BODY: 'nothing', PR_LABELS: '', PR_HEAD_REF: 'main' }, stdout, stderr);

  assert.equal(code, 1);
  assert.equal(stdout.text, '');
  assert.equal(stderr.text.match(/^pr-policy: /gm)?.length, 5, 'four problems plus the pointer to CONTRIBUTING.md');
});

test('payloadFromEnv trims labels and ignores the empty string', () => {
  assert.deepEqual(payloadFromEnv({ PR_LABELS: ' type:docs , ,status:approved ' }), {
    body: '',
    labels: ['type:docs', 'status:approved'],
    headRef: '',
  });
});

test('running the script as a command enforces the policy instead of passing silently', () => {
  const script = join(import.meta.dirname, '..', 'scripts', 'check-pr-policy.js');

  const good = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      PR_BODY: 'Closes #1\n\nJudged-J2: not-applicable: the fixture states the field',
      PR_LABELS: 'type:feature',
      PR_HEAD_REF: 'feat/v0.1',
    },
  });
  assert.equal(good.status, 0, good.stderr);
  assert.match(
    good.stdout,
    /^pr-policy: issue link, one type label, a conventional branch name and its J2 round$/m,
  );

  const bad = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, PR_BODY: '', PR_LABELS: '', PR_HEAD_REF: 'main' },
  });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /^pr-policy: the body does not link an issue/);
});
