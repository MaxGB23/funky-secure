/**
 * The commit-message check (`S3` of `odd/tasks/what-no-gate-sees.md`, `I-121`).
 *
 * The tree gate reads tracked files. A commit message is not the tree, and it is where a pasted path survives
 * longest: indexed, public, permanent, and inherited by every clone. This reads every message in a range and
 * applies the same rule the tree gate applies: `scanLine` from `scripts/home-path.js`, imported and never
 * restated (`S1`). The pattern and the allowlist stay with the tree gate, which holds them against the page that
 * owns them.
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

/**
 * One record, delimited by a byte a message cannot be mistaken for: a sentinel, the full sha, a sentinel, the raw
 * message. `%B` may hold any text, including a line of exactly 40 hex characters, so the boundary is the sentinel
 * and never a line that looks like a header — a body quoting a full sha used to start a phantom commit, and every
 * line below the quote was reported against it.
 */
const FORMAT = '--format=%x00%H%x00%B';

/** The delimiter `%x00` emits between the record's pieces. */
const SENTINEL = '\0';

/** A record's first piece is the full sha, and nothing else is a header. */
const SHA = /^[0-9a-f]{40}$/;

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
 * Split `git log --format=%x00%H%x00%B` into one record per commit. The sentinel is the boundary, so a message
 * that quotes a full sha stays inside the record it was written in; every line of it belongs to that commit and
 * keeps its own number, because a line is the unit the rule is read in.
 * @param {string} text
 * @returns {{ sha: string, lines: string[] }[]}
 */
export function parseLog(text) {
  const pieces = String(text ?? '').split(SENTINEL);
  const commits = [];

  // Each record opens with its own sentinel, so from index 1 the pieces pair up as (sha, message). The piece
  // before the first sentinel is whatever git printed ahead of the first record, which is nothing.
  for (let index = 1; index + 1 < pieces.length; index += 2) {
    const sha = pieces[index].trim();
    // A piece that is not a full sha is not a record: skipping it loses a commit, while reading it as one would
    // attribute its message to a commit that never carried it.
    if (!SHA.test(sha)) continue;
    commits.push({ sha, lines: messageLines(pieces[index + 1]) });
  }

  return commits;
}

/**
 * One raw message as the lines the rule reads. The carriage return is the line ending and never a byte of the
 * line: a message written on Windows is not a different message, and a `\r` left on the line would be a byte
 * after a redacted placeholder that ends it, hiding an offence `docs/testing.md` refuses.
 * @param {string} body
 * @returns {string[]}
 */
function messageLines(body) {
  return String(body)
    .split('\n')
    .map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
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
