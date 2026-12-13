/**
 * The staged-content check behind `.githooks/pre-commit` (`S6` of `odd/tasks/what-no-gate-sees.md`, `I-122`).
 *
 * The tree gate reads tracked files as they are on disk, and a commit does not take the disk: it takes the index.
 * A contributor who stages a capture and then cleans the file in the working tree would commit the leak through a
 * hook that read the working tree, and that is exactly the case `L3` of the task names — so this reads the staged
 * blobs, one process over the whole index.
 *
 * `git grep --cached -I -n -e ''` is that process: `--cached` reads the index rather than the tree, `-I` skips
 * binary by git's own heuristic, `-n` gives the line number, `-e ''` matches every line so no pattern narrower
 * than the rule decides what the rule is applied to, and the output is `file:line:text`.
 *
 * The rule is `scripts/home-path.js`, imported and never restated (`S1`): this reader takes the line scan alone —
 * the pattern and the allowlist are the tree gate's, held against the page that owns them — so a hook that
 * invented a second copy of the rule would be green over what the gate reddens.
 *
 * The red names `file:line:column` and the cure, and never the segment (`S5`): a check that prints the account has
 * published it a second time, in the pre-commit output a contributor pastes into the issue that started this.
 */

import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { scanLine } from './home-path.js';

/** Every line of every staged text blob, in one call: the index is the input, so a filter here would be a rule. */
//
// The record shape is pinned here rather than inherited: `grep.heading`, `grep.lineNumber` and `grep.column`
// all rewrite `file:line:text`, and under a heading every match becomes a line the parser drops — a green hook
// over the leak it exists to stop. `--no-color` keeps a configured colour out of the text.
const GREP_ARGS = [
  '-c', 'grep.heading=false', '-c', 'grep.lineNumber=true', '-c', 'grep.column=false',
  'grep', '--cached', '--no-heading', '--full-name', '--no-color', '-I', '-n', '-e', '',
];

/** A `git` with no ceiling does not fail, it hangs, and the commit would sit there until the contributor gives up. */
const GIT_TIMEOUT_MS = 60_000;

/** The bytes one index may answer with: this repository's, with room for a large vendored tree. */
const GIT_MAX_BUFFER = 64 * 1024 * 1024;

/**
 * `git grep -n` output as records. The file name is everything before the first colon and the line number is
 * everything before the second, so a colon inside the line's own text is text and not a boundary.
 *
 * The declared limitation: a POSIX path that carries a colon is split at that colon, so its finding is reported
 * under a truncated name at line 0. It fails closed — the line is still scanned and still reported, and only its
 * location is wrong — which is why this is a declared limitation rather than a silent pass. `git grep` does offer
 * the separator that would make this exact — `-z` / `--null` ends a path with a NUL instead of a colon, so a path
 * carrying a colon is still one field — and this reader does not ask for it: `-z` changes the record shape, the
 * parser built from it and every case that pins them, which is `B32` and not this reader's to switch. Until then
 * `git grep` prints nothing between the path and the line number that this could read as a boundary, so a record
 * is split at its first two colons and `tests/githooks.test.js` asserts this behaviour directly.
 * A line the parser cannot split is not a `git grep -n` record: a heading, a format a configuration rewrote, or a
 * line git printed for another reason. Dropping it silently is how a green hook hides a leak, so it is counted and
 * the reader refuses. The shape is pinned on the command line too, and this is what happens if a future git
 * disagrees with the pin.
 * @param {string} text
 * @returns {{ records: { file: string, line: number, text: string }[], unparsed: number }}
 */
export function parseGrep(text) {
  const records = [];
  let unparsed = 0;

  for (const record of String(text ?? '').split('\n')) {
    if (record === '') continue;
    const fileEnd = record.indexOf(':');
    const lineEnd = fileEnd === -1 ? -1 : record.indexOf(':', fileEnd + 1);
    if (fileEnd === -1 || lineEnd === -1) {
      unparsed += 1;
      continue;
    }
    const number = record.slice(fileEnd + 1, lineEnd);
    // A record whose second field is not a number is not a `git grep -n` record — a path carrying a colon, or a
    // line git printed for another reason. Skipping it would lose a line, so it is read as text at no line number
    // instead: `0` is visibly not a location, and the finding is still reported.
    records.push({
      file: record.slice(0, fileEnd),
      line: /^\d+$/.test(number) ? Number(number) : 0,
      // One trailing carriage return is the line terminator `git grep` did not split on, and it is not part of the
      // text: a line ending in the placeholder carries a `\r` where a byte after the capture belongs, so reading it
      // as content answers clean over exactly the line this rule refuses (F1). Exactly one is stripped — a `\r`
      // with content after it is content — which is why this is `\r$` and not `\r` over the line.
      text: record.slice(lineEnd + 1).replace(/\r$/, ''),
    });
  }

  return { records, unparsed };
}

/**
 * Every staged line that offends, located by file, line and column, in the words a contributor can act on. Pure,
 * so the red path is proved on a record built in a test instead of on a mutation nobody repeats. Never prints the
 * captured segment (`S5`).
 * @param {{ file: string, line: number, text: string }[]} records
 * @returns {{ ok: boolean, problems: string[], hits: number }}
 */
export function checkStaged(records) {
  const problems = [];
  let hits = 0;

  for (const record of records) {
    const scanned = scanLine(record.text);
    hits += scanned.hits;
    for (const offence of scanned.offences) {
      problems.push(
        `${record.file}:${record.line}:${offence.column}: a home directory that is not a placeholder — ${offence.message}; write <user>, and docs/testing.md lists what may stand there`,
      );
    }
  }

  return { ok: problems.length === 0, problems, hits };
}

/**
 * The index as `git grep` answers it, or the reason it could not be read. Never both, and never an empty answer for
 * a question git refused: `ok: false` is what keeps an unreadable index from becoming a green hook.
 * @param {{ spawn?: Function, cwd?: string }} [options]
 * @returns {{ ok: true, records: { file: string, line: number, text: string }[] } | { ok: false, problem: string }}
 */
export function readStaged({ spawn = spawnSync, cwd = process.cwd() } = {}) {
  const result = spawn('git', GREP_ARGS, {
    cwd,
    encoding: 'utf8',
    maxBuffer: GIT_MAX_BUFFER,
    timeout: GIT_TIMEOUT_MS,
  });

  if (result?.error) return { ok: false, problem: result.error.message };

  // `git grep` exits 1 for "nothing matched", which is the clean index; it exits 1 for a fatal it could not
  // answer too, so the status alone is not the answer — an index with nothing staged says nothing on stderr.
  if (result?.status === 1) {
    const printed = String(result?.stderr ?? '').trim();
    if (printed === '') return { ok: true, records: [] };
    return { ok: false, problem: printed };
  }

  if (result?.status !== 0) {
    const printed = String(result?.stderr ?? '').trim();
    return {
      ok: false,
      problem: printed === '' ? `git grep --cached exited ${result?.status ?? 'without a status'}` : printed,
    };
  }

  const { records, unparsed } = parseGrep(result.stdout);
  if (unparsed > 0) {
    return {
      ok: false,
      problem: `git grep answered ${unparsed} line(s) in a shape this parser does not read, so the answer cannot be trusted`,
    };
  }
  return { ok: true, records };
}

/**
 * @param {{ write: (chunk: string) => boolean }} [stdout]
 * @param {{ write: (chunk: string) => boolean }} [stderr]
 * @param {() => ({ ok: true, records: object[] } | { ok: false, problem: string })} [read] the index as one answer,
 *   injectable so the refusal branch is proved without a platform's git deciding whether it refuses
 * @returns {number} exit code: `0` read and clean, `1` a staged line offends, `2` the index could not be read
 */
export function run(stdout = process.stdout, stderr = process.stderr, read = readStaged()) {

  if (!read.ok) {
    stderr.write(`check-staged: cannot read the index: ${read.problem}\n`);
    stderr.write('check-staged: an index that cannot be read is not an empty index, so this stops the commit\n');
    return 2;
  }

  const { ok, problems } = checkStaged(read.records);

  if (ok) {
    stdout.write(`check-staged: ${read.records.length} staged line(s) carry no home path\n`);
    return 0;
  }

  for (const problem of problems) stderr.write(`check-staged: ${problem}\n`);
  stderr.write(
    'check-staged: rewrite the line with <user>, stage it again and commit; docs/testing.md says what may stand\n' +
      'check-staged: `git commit --no-verify` skips this hook, and CI still checks the tree\n',
  );
  return 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run();
}
