/**
 * The commit-message check (`S3` of `odd/tasks/what-no-gate-sees.md`, `I-121`).
 *
 * The tree gate reads tracked files. A commit message is not the tree, and it is where a pasted path survives
 * longest: indexed, public, permanent, and inherited by every clone. This reads every message in a range and
 * applies the same rule the tree gate applies — the pattern, the allowlist and the line scan are
 * `scripts/home-path.js`, imported and never restated (`S1`).
 *
 * **A range it cannot read fails the job.** `git log` over a branch that was never fetched, a shallow clone or a
 * base that does not exist answers nothing, and answering nothing looks exactly like a clean history. `L3` of the
 * task is that failure: a message check green over zero messages is worse than no check, because it says the
 * surface was read.
 *
 * The red names the commit, the line and the cure, and never the segment (`S5`): printing the account is
 * publishing it a second time, in the log this check exists to keep clean.
 */

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { scanLine } from './home-path.js';

/** The commit and its raw message in one call, in a shape a line reader splits: `%H` on a line, then `%B`. */
const FORMAT = '--format=%H%n%B';

/** A record header is the full sha on a line of its own, at the start or after the blank line `%B` leaves. */
const HEADER = /^[0-9a-f]{40}$/;

/** A `git` with no ceiling does not fail, it hangs, and the job would sit there until the runner gives up. */
const GIT_TIMEOUT_MS = 60_000;

/** The bytes one range's history may answer with: a large pull request, never an unbounded repository. */
const GIT_MAX_BUFFER = 64 * 1024 * 1024;

/**
 * The range the workflow hands over. A pull request gives its base and the checked-out commit; a push gives the
 * commit `before` it and the commit it pushed. With no base the range is the head alone, and with neither it is
 * `HEAD`, so a local run measures what it has.
 * @param {Record<string, string|undefined>} [env]
 * @returns {string}
 */
export function rangeFromEnv(env = {}) {
  const base = (env.PR_BASE ?? '').trim();
  const head = (env.PR_HEAD ?? '').trim() || 'HEAD';
  return base === '' ? head : `${base}..${head}`;
}

/**
 * Split `git log --format=%H%n%B` into one record per commit. A line of 40 hex characters at the start of the
 * output or right after the blank line `%B` leaves is a header; every other line belongs to the message above it,
 * and keeps its own number, because a line is the unit the rule is read in.
 * @param {string} text
 * @returns {{ sha: string, lines: string[] }[]}
 */
export function parseLog(text) {
  const commits = [];
  let current = null;
  let previous = '';

  for (const raw of String(text ?? '').split('\n')) {
    // A message written on Windows is not a different message: the carriage return is the line ending, never a
    // byte of the line the rule reads.
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;

    if (HEADER.test(line) && (current === null || previous === '')) {
      current = { sha: line, lines: [] };
      commits.push(current);
    } else if (current !== null) {
      current.lines.push(line);
    }
    previous = line;
  }

  return commits;
}

/**
 * Every message line that offends, located by the commit's short sha and the line's own number, in the words a
 * contributor can act on. Pure, and never prints the captured segment (`S5`).
 * @param {{ sha: string, lines: string[] }[]} commits
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function checkMessages(commits) {
  const problems = [];

  for (const commit of commits) {
    for (const [index, line] of commit.lines.entries()) {
      for (const offence of scanLine(line).offences) {
        problems.push(
          `${commit.sha.slice(0, 7)} line ${index + 1}: a home directory that is not a placeholder — ${offence.message}; write <user>, and docs/testing.md lists what may stand there`,
        );
      }
    }
  }

  return { ok: problems.length === 0, problems };
}

/**
 * The history of one range, or the reason it could not be read. Never both, and never an empty answer for a
 * question git refused: `ok: false` is what keeps a missing range from becoming a green check.
 * @param {string} range
 * @param {{ spawn?: Function, cwd?: string }} [options]
 * @returns {{ ok: true, commits: { sha: string, lines: string[] }[] } | { ok: false, problem: string }}
 */
export function readMessages(range, { spawn = spawnSync, cwd = process.cwd() } = {}) {
  const result = spawn('git', ['log', FORMAT, range], {
    cwd,
    encoding: 'utf8',
    maxBuffer: GIT_MAX_BUFFER,
    timeout: GIT_TIMEOUT_MS,
  });

  if (result?.error) return { ok: false, problem: result.error.message };

  if (result?.status !== 0) {
    const printed = String(result?.stderr ?? '').trim();
    return {
      ok: false,
      problem: printed === '' ? `git log ${range} exited ${result?.status ?? 'without a status'}` : printed,
    };
  }

  return { ok: true, commits: parseLog(result.stdout) };
}

/**
 * @param {object} [env]
 * @param {{ write: (chunk: string) => boolean }} [stdout]
 * @param {{ write: (chunk: string) => boolean }} [stderr]
 * @returns {number} exit code: `0` read and clean, `1` a message offends, `2` the range could not be read
 */
export function run(env = {}, stdout = process.stdout, stderr = process.stderr) {
  const range = rangeFromEnv(env);
  const read = readMessages(range);

  if (!read.ok) {
    stderr.write(`check-commits: cannot read the range ${range}: ${read.problem}\n`);
    stderr.write('check-commits: a range that cannot be read is not an empty range, so this fails the job\n');
    return 2;
  }

  const { ok, problems } = checkMessages(read.commits);

  if (ok) {
    stdout.write(`check-commits: ${read.commits.length} commit message(s) in ${range} carry no home path\n`);
    return 0;
  }

  for (const problem of problems) stderr.write(`check-commits: ${problem}\n`);
  stderr.write(
    'check-commits: reword it with `git rebase -i`, then push with `git push --force-with-lease`; see CONTRIBUTING.md\n',
  );
  return 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.env);
}
