import { pathToFileURL } from 'node:url';

import { scanLine } from './home-path.js';

/** The pull request policy this repository documents in `CONTRIBUTING.md`, enforced instead of hoped
 * for. Four facts decide it, all of them visible in the pull request payload: the body links an
 * issue, exactly one `type:*` label is applied, the head branch follows `type/description`, and neither
 * the body nor the title carries a home segment that is not a placeholder.
 *
 * The requirement this does not assert — the issue carries `status:approved` — is a maintainer judgement, so it is
 * not checked here; `CONTRIBUTING.md` says who checks it.
 */

const BRANCH = /^(feat|fix|chore|docs|style|refactor|perf|test|build|ci|revert)\/[a-z0-9._-]+$/;
const ISSUE_REFERENCE = /\b(?:closes|fixes|resolves|refs)\s+#\d+\b/i;
const TYPE_LABEL = /^type:/;

/**
 * The home-path rule over one surface, in the words a contributor can act on (`S2`, `S5`).
 *
 * `surface` names what a contributor reads — `the body`, with the line the segment sits on, or `the title`, which
 * has one line. The captured segment is never printed: a check that echoes the account has published it a second
 * time, and `scanLine`'s own message describes the capture by length instead. The scan is `scripts/home-path.js`
 * and this reader imports it alone, as the other capture readers do; the pattern and the allowlist stay with the
 * tree gate, held against the page that owns them (`S1`). A line is the unit, and a carriage
 * return is not a byte of it: a body typed on Windows is scanned as the lines it holds.
 * @param {string} surface the name a contributor reads, `the body` or `the title`
 * @param {string|null} text
 * @returns {string[]}
 */
function homePathProblems(surface, text) {
  if (typeof text !== 'string') return [];

  const problems = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    for (const offence of scanLine(line).offences) {
      const where = surface === 'the body' ? `${surface} line ${index + 1}` : surface;
      problems.push(
        `${where}: a home directory that is not a placeholder — ${offence.message}; write <user>, and docs/testing.md lists what may stand there`,
      );
    }
  }
  return problems;
}

/**
 * @param {{ body?: string|null, title?: string|null, labels?: Array<string>, headRef?: string|null }} input
 * @returns {{ ok: boolean, problems: Array<string> }}
 */
export function checkPolicy({ body = null, title = null, labels = [], headRef = null } = {}) {
  const problems = [];

  if (typeof body !== 'string' || !ISSUE_REFERENCE.test(body)) {
    problems.push('the body does not link an issue: write Closes #N, Fixes #N or Refs #N');
  }

  const typeLabels = labels.filter((label) => TYPE_LABEL.test(label));
  if (typeLabels.length !== 1) {
    problems.push(
      typeLabels.length === 0
        ? 'no type:* label: apply exactly one'
        : `${typeLabels.length} type:* labels (${typeLabels.join(', ')}): apply exactly one`,
    );
  }

  if (typeof headRef !== 'string' || !BRANCH.test(headRef)) {
    problems.push(
      `the branch "${headRef ?? ''}" does not match type/description, for example feat/quarantine-floor`,
    );
  }

  // Last, so the three facts that predate this rule keep the order their messages were written in. The title is
  // a surface of its own: GitHub writes it into the merge commit's message on `main`, where a pasted path
  // outlives every later edit of the pull request.
  problems.push(...homePathProblems('the body', body));
  problems.push(...homePathProblems('the title', title));

  return { ok: problems.length === 0, problems };
}

/** The payload the workflow hands over, as plain strings. */
export function payloadFromEnv(env = {}) {
  return {
    body: env.PR_BODY ?? '',
    title: env.PR_TITLE ?? '',
    labels: (env.PR_LABELS ?? '')
      .split(',')
      .map((label) => label.trim())
      .filter((label) => label !== ''),
    headRef: env.PR_HEAD_REF ?? '',
  };
}

/**
 * @param {object} [env]
 * @param {{ write: (chunk: string) => boolean }} [stdout]
 * @param {{ write: (chunk: string) => boolean }} [stderr]
 * @returns {number} exit code
 */
export function run(env = {}, stdout = process.stdout, stderr = process.stderr) {
  const { ok, problems } = checkPolicy(payloadFromEnv(env));

  if (ok) {
    stdout.write('pr-policy: issue link, one type label and a conventional branch name\n');
    return 0;
  }

  for (const problem of problems) stderr.write(`pr-policy: ${problem}\n`);
  stderr.write('pr-policy: see CONTRIBUTING.md\n');
  return 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.env);
}
