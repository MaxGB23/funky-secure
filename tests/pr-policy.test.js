import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import assert from 'node:assert/strict';

import { checkPolicy, payloadFromEnv, run } from '../scripts/check-pr-policy.js';

const GOOD = {
  body: 'Closes #7\n\n## Summary\n- add the golden reports\n',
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
  assert.equal(checkPolicy({ ...GOOD, body: 'Refs #12' }).ok, true, 'a non-closing reference is allowed');
});

test('rejects a body that links no issue', () => {
  const { ok, problems } = checkPolicy({ ...GOOD, body: '## Summary\n- something' });

  assert.equal(ok, false);
  assert.match(problems[0], /does not link an issue/);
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
  assert.equal(stderr.text.match(/^pr-policy: /gm)?.length, 4, 'three problems plus the pointer to CONTRIBUTING.md');
});

test('a label list is trimmed and an empty entry is dropped', () => {
  assert.deepEqual(payloadFromEnv({ PR_LABELS: ' type:docs , ,status:approved ' }), {
    body: '',
    title: '',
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
      PR_BODY: 'Closes #1',
      PR_LABELS: 'type:feature',
      PR_HEAD_REF: 'feat/v0.1',
    },
  });
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /^pr-policy: issue link, one type label and a conventional branch name$/m);

  const bad = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, PR_BODY: '', PR_LABELS: '', PR_HEAD_REF: 'main' },
  });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /^pr-policy: the body does not link an issue/);
});

/// The home-path rule on the body and the title (`S2`, `S5` of `odd/tasks/what-no-gate-sees.md`, `I-121`).
/// A failing fixture cannot be written out whole: the repository's own tree gate reads this file and a line
/// carrying a real-looking path would redden it. So every fixture here is assembled from parts at run time,
/// the shape `tests/docs-contract.test.js` already uses for the same reason (`S4`).

/** The segment a failing fixture carries. Asserted absent from every message: a check that prints it publishes it. */
const SEGMENT = 'acct';

/** A home path that is not a placeholder, assembled a piece at a time. */
const HOME_PATH = ['C:', '\\', 'Users', '\\', SEGMENT, '\\', 'AppData'].join('');

/** The same path with the placeholder the cure writes. */
const PLACEHOLDER_PATH = ['C:', '\\', 'Users', '\\', '<user>', '\\', 'AppData'].join('');

test('rejects a body that names a home directory, and never prints the segment', () => {
  const body = `Closes #7\n\nHere is the log:\n${HOME_PATH}\n`;
  const { ok, problems } = checkPolicy({ ...GOOD, body });

  assert.equal(ok, false);
  const located = problems.filter((problem) => problem.startsWith('the body line 4: '));
  assert.equal(located.length, 1, `expected exactly one problem on the body's fourth line, got: ${problems.join(' | ')}`);
  assert.match(
    problems.join('\n'),
    /write <user>/,
    'the problem does not name the cure, so a contributor knows the finding and not the fix (S5)',
  );
  assert.doesNotMatch(
    problems.join('\n'),
    new RegExp(SEGMENT),
    'the problem printed the segment: a check that echoes the account has published it a second time (S5)',
  );
});

test('accepts a body whose home directory is the placeholder', () => {
  const body = `Closes #7\n\nHere is the log:\n${PLACEHOLDER_PATH}\n`;
  assert.deepEqual(checkPolicy({ ...GOOD, body }), { ok: true, problems: [] });
});

test('rejects a redacted body whose line still ends with the placeholder, and names the line', () => {
  // A redaction pasted as the last thing on its line has no byte after it to say where the segment stopped, so
  // the tree gate refuses it and so does this one. The message names the line, which is what a contributor
  // moves; it does not name a byte, because the byte is the finding and not the cure.
  const body = `Closes #7\n\nPasted:\n${['C:', '\\', 'Users', '\\', '<user>'].join('')}\n`;
  const { ok, problems } = checkPolicy({ ...GOOD, body });

  assert.equal(ok, false);
  assert.equal(problems.length, 1, `expected only the home-path problem, got: ${problems.join(' | ')}`);
  assert.match(problems[0], /^the body line 4: /, 'the problem does not say which line to move');
  assert.match(problems[0], /reaches the end of the line: yes/);
});

test('rejects a CRLF body whose line ends on the placeholder, so the line ending hides nothing', () => {
  // The same rule on the line ending a Windows paste carries. A `\r` left on the line is a byte after the
  // placeholder, and reading it as one would accept exactly the redaction `docs/testing.md` refuses.
  const redacted = ['C:', '\\', 'Users', '\\', '<user>'].join('');
  const body = ['Closes #7', '', 'Pasted:', redacted, ''].join('\r\n');
  const { ok, problems } = checkPolicy({ ...GOOD, body });

  assert.equal(ok, false, 'a CRLF body whose line ends on the placeholder was accepted');
  assert.equal(problems.length, 1, `expected only the home-path problem, got: ${problems.join(' | ')}`);
  assert.match(problems[0], /^the body line 4: /, 'the problem does not say which line to move');
  assert.match(problems[0], /reaches the end of the line: yes/);
});

test('rejects a title that names a home directory, because the merge commit inherits it', () => {
  const { ok, problems } = checkPolicy({ ...GOOD, title: `docs: fix ${HOME_PATH} handling` });

  assert.equal(ok, false);
  assert.equal(problems.length, 1, `expected only the home-path problem, got: ${problems.join(' | ')}`);
  assert.match(problems[0], /^the title: /, 'a title problem must name the title as where it was found');
  assert.doesNotMatch(problems[0], new RegExp(SEGMENT));
});

test('accepts a title that carries the placeholder or no path at all', () => {
  for (const title of [`docs: fix ${PLACEHOLDER_PATH} handling`, 'docs: the plan, corrected by two judges']) {
    assert.deepEqual(checkPolicy({ ...GOOD, title }), { ok: true, problems: [] }, `expected ${title} to pass`);
  }
});

test('the command refuses a body that names a home directory, and exits 1', () => {
  const stdout = capture();
  const stderr = capture();
  const code = run(
    { PR_BODY: `Closes #1\n\n${HOME_PATH}`, PR_LABELS: 'type:docs', PR_HEAD_REF: 'docs/what-no-gate-sees' },
    stdout,
    stderr,
  );

  assert.equal(code, 1);
  assert.equal(stdout.text, '');
  assert.match(stderr.text, /^pr-policy: the body line 3: a home directory that is not a placeholder/m);
  assert.match(stderr.text, /^pr-policy: see CONTRIBUTING\.md$/m);
  assert.doesNotMatch(stderr.text, new RegExp(SEGMENT));
});

test('a title is handed to the policy beside the body, and a missing one is empty, never undefined', () => {
  assert.equal(payloadFromEnv({ PR_TITLE: 'docs: a title' }).title, 'docs: a title');
  assert.equal(payloadFromEnv({}).title, '', 'a missing title is the empty string, never undefined');
});
