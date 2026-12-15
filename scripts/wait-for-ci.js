/**
 * Waits for the CI runs of one commit and reports one of three outcomes instead of a boolean.
 *
 * This exists because a hand-rolled polling loop compares what it printed with what it expected, and
 * gets it wrong in a way that looks like a CI problem: a loop that emits `completed|success` and then
 * matches `completed/success*` never fires, spins to its own timeout, and reports a green run as a
 * failure. Two of those in one day, once on a stale status field from the API and once on a separator
 * mismatch, are why the predicate lives here and not in a shell one-liner.
 *
 * One commit carries several runs, and several workflows. `B33` is the defect of reading one of them:
 * the newest run of *any* workflow answered for the commit, so a green `drift` reported `passed` over a
 * red `ci`. Every run of the commit decides here, by the join `scripts/open-pr.js:655-670` writes for
 * its own set: any failure fails, else any undecided run is unknown, else it passed.
 *
 * The accepted conclusions are the ones `AGENTS.md` names for the merge gate. A run whose own
 * conclusion says success but which carries a failed job is a failure here, because the gate is the
 * matrix and not the run's summary.
 */
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** The process exits: a passed gate, a failed one, and one nobody can decide. */
export const PASS = 0;
export const FAIL = 1;
export const UNKNOWN = 2;

const ACCEPTED = new Set(['success', 'skipped', 'neutral']);
/**
 * A failure, at either level: a job or a run concluded one. Everything else outside `ACCEPTED` never
 * answered. `startup_failure` is the run-level value; the other two occur at both levels.
 */
const FAILED_STATE = new Set(['failure', 'timed_out', 'startup_failure']);
/** States a human has to clear, at either level: waiting will not change them, so the wait returns at once. */
const TERMINAL_STATE = new Set(['action_required', 'stale']);
/** `gh run list` answers 20 by default; one commit of two workflows and two events stays far below. */
const RUN_LIMIT = 30;
const DEFAULT_TIMEOUT_SECONDS = 900;
const DEFAULT_INTERVAL_SECONDS = 15;
/** The only form `gh run list --commit` matches; anything shorter answers an empty list. */
const FULL_SHA = /^[0-9a-f]{40}$/;

/**
 * The options every child process gets. The timeout is not a nicety: `gh` on a network stall, or
 * `git` on a lock another process holds, does not fail — it hangs, and a wait that never returns is a
 * hang wearing the costume of a wait. Bounded by the wait's own budget, so `--timeout 30` cannot spend
 * longer than 30 seconds inside one child.
 *
 * @param {number} timeoutMs
 */
export function childOptions(timeoutMs) {
  return { encoding: 'utf8', timeout: timeoutMs };
}

/**
 * The names of the jobs in a set, as one clause: `pr-policy=failure, test=timed_out`.
 *
 * @param {Array<{ name?: string, conclusion?: string|null }>} jobs
 * @returns {string}
 */
function named(jobs) {
  return jobs.map((job) => `${job.name ?? '(unnamed job)'}=${job.conclusion ?? 'no conclusion'}`).join(', ');
}

/**
 * One run, as a function of what the API answered. No clock, no process: the three callers — the
 * command line, the tests and any later reader — cannot disagree about what a given answer means.
 *
 * The classification is the whole of `B33`'s second half: a job that answered a failure fails the gate,
 * and a job that never answered — `cancelled`, `action_required`, `stale`, or a conclusion the API did
 * not report — is unknown, because exit `1` says "it broke" about something that did not run, and
 * `CONTRIBUTING.md` says `2` never means failure.
 *
 * @param {{ run?: { databaseId?: number, status?: string, conclusion?: string, workflowName?: string } | null, jobs?: Array<{ name?: string, conclusion?: string|null }> }} answer
 * @returns {{ code: number, state: 'passed'|'failed'|'unknown', reason: string, lines: string[], stuck?: boolean }}
 */
export function decideGate({ run = null, jobs = [] } = {}) {
  const list = Array.isArray(jobs) ? jobs : [];

  if (run === null || typeof run !== 'object') {
    return { code: UNKNOWN, state: 'unknown', reason: 'no run for this commit yet', lines: [] };
  }
  if (run.status !== 'completed') {
    return {
      code: UNKNOWN,
      state: 'unknown',
      reason: `the run is ${run.status ?? 'in an unreadable state'}`,
      lines: [],
    };
  }

  const lines = list.map((job) => `  ${job.name ?? '(unnamed job)'}: ${job.conclusion ?? 'unknown'}`);
  if (list.length === 0) {
    // A run that reports no job and concluded a failure never started: `startup_failure` is a
    // run-level value, the one place this branch can see it.
    if (FAILED_STATE.has(run.conclusion)) {
      return {
        code: FAIL,
        state: 'failed',
        reason: `the run concluded ${run.conclusion} and reports no job`,
        lines,
      };
    }
    if (TERMINAL_STATE.has(run.conclusion)) {
      return {
        code: UNKNOWN,
        state: 'unknown',
        stuck: true,
        reason: `the run concluded ${run.conclusion} and reports no job — waiting will not change it`,
        lines,
      };
    }
    return { code: UNKNOWN, state: 'unknown', reason: 'the run reports no job', lines };
  }

  const failed = list.filter((job) => FAILED_STATE.has(job.conclusion));
  if (failed.length > 0) {
    return {
      code: FAIL,
      state: 'failed',
      reason: `${failed.length} job(s) concluded a failure: ${named(failed)}`,
      lines,
    };
  }

  const unanswered = list.filter((job) => !ACCEPTED.has(job.conclusion));
  if (unanswered.length > 0) {
    return {
      code: UNKNOWN,
      state: 'unknown',
      stuck: unanswered.every((job) => TERMINAL_STATE.has(job.conclusion)),
      reason: `${unanswered.length} job(s) never answered: ${named(unanswered)}`,
      lines,
    };
  }

  // The matrix is the gate, so a failed job is a failure whatever the run summary says. The reverse
  // does not follow: a summary that disagrees with a green matrix is the stale field this command
  // exists to survive, and a stale field is a run nobody can decide yet — never a red check.
  if (!ACCEPTED.has(run.conclusion)) {
    return {
      code: UNKNOWN,
      state: 'unknown',
      stuck: TERMINAL_STATE.has(run.conclusion),
      reason: `the run concluded ${run.conclusion ?? 'in an unreadable state'} while every job is accepted`,
      lines,
    };
  }

  return { code: PASS, state: 'passed', reason: `run ${run.databaseId ?? ''}`.trim(), lines };
}

/**
 * The join, over every run of one commit: any failure fails the gate, else any undecided run leaves it
 * unknown, else it passed. The rule is `scripts/open-pr.js:655-670`'s, written the same way on purpose
 * — a green sibling never averages a red one away, and an undecided sibling never averages to green.
 *
 * @param {Array<{ run?: object, jobs?: Array<object> }>} answers
 * @returns {{ code: number, state: 'passed'|'failed'|'unknown', reason: string, lines: string[], stuck?: boolean }}
 */
export function decideRuns(answers = []) {
  const list = Array.isArray(answers) ? answers : [];
  if (list.length === 0) {
    return { code: UNKNOWN, state: 'unknown', reason: 'no run for this commit yet', lines: [] };
  }

  const judged = list.map((answer) => {
    const run = answer?.run ?? null;
    return { run, verdict: decideGate(answer ?? {}) };
  });
  const label = (run) => `run ${run?.databaseId ?? '?'}${run?.workflowName ? ` ${run.workflowName}` : ''}`;
  const lines = judged.flatMap(({ run, verdict }) => [
    `  ${label(run)}: ${verdict.state} — ${verdict.reason}`,
    ...verdict.lines,
  ]);

  const failed = judged.find(({ verdict }) => verdict.code === FAIL);
  if (failed) {
    return { code: FAIL, state: 'failed', reason: `${label(failed.run)}: ${failed.verdict.reason}`, lines };
  }

  const undecided = judged.find(({ verdict }) => verdict.code === UNKNOWN);
  if (undecided) {
    // The at-once return is the set's, not one run's: while any run is undecided in a way waiting
    // can resolve — an in-progress sibling can still go red — the wait keeps waiting.
    const undecidedAll = judged.filter(({ verdict }) => verdict.code === UNKNOWN);
    const stuck = undecidedAll.every(({ verdict }) => verdict.stuck === true);
    const selected = stuck ? undecided : (undecidedAll.find(({ verdict }) => verdict.stuck !== true) ?? undecided);
    return {
      code: UNKNOWN,
      state: 'unknown',
      stuck,
      reason: `${label(selected.run)}: ${selected.verdict.reason}`,
      lines,
    };
  }

  return { code: PASS, state: 'passed', reason: `${judged.length} run(s) of this commit accepted`, lines };
}

/**
 * One line naming what a `gh` call could not do, taken from what it printed. A failure that says only
 * "not ok" leaves the reader to guess between a missing run, a missing login and a broken network.
 *
 * @param {string} step
 * @param {{ stderr?: string } | undefined} answer
 * @returns {string}
 */
function describe(step, answer) {
  const detail = String(answer?.stderr ?? '').trim().split('\n')[0];
  return detail === '' ? `${step} failed` : `${step} failed: ${detail}`;
}

/**
 * The runs of one commit, as the API lists them.
 *
 * @param {(args: string[]) => { ok: boolean, stdout: string, stderr?: string }} exec
 * @param {string} sha
 * @returns {{ runs: Array<object>, problem: string|null }}
 */
function listRuns(exec, sha) {
  const listed = exec([
    'run',
    'list',
    '--commit',
    sha,
    '--limit',
    String(RUN_LIMIT),
    '--json',
    'databaseId,status,conclusion,workflowName',
  ]);
  if (!listed.ok) return { runs: [], problem: describe('gh run list', listed) };

  let parsed;
  try {
    parsed = JSON.parse(listed.stdout);
  } catch {
    return { runs: [], problem: 'gh run list printed something that is not JSON' };
  }
  // An empty list is a measurement: the API answered, and this commit has no run. That is the one
  // case where "no run yet" is true, so it is also the only case with nothing to report.
  if (!Array.isArray(parsed)) return { runs: [], problem: null };
  return { runs: parsed, problem: null };
}

/**
 * Asks the API about one commit, through the answer shapes `decideRuns` reads.
 *
 * The list is read twice and the two reads must name the same runs. A commit's runs do not appear at
 * once — `drift` and `ci` are created by separate events — so a single read can see a set that is still
 * growing and answer `passed` over a run that has not been created yet. That is the same rule
 * `scripts/open-pr.js:286-300` implements with `sameIds` at `:309-312`; here it is two consecutive
 * reads inside one attempt, so the wait keeps its interval.
 *
 * @param {(args: string[]) => { ok: boolean, stdout: string, stderr?: string }} exec
 * @param {string} sha
 * @returns {{ answers: Array<{ run: object, jobs: Array<object> }>, problem: string|null, growing: boolean }}
 */
export function query(exec, sha) {
  const first = listRuns(exec, sha);
  if (first.problem !== null) return { answers: [], problem: first.problem, growing: false };
  if (first.runs.length === 0) return { answers: [], problem: null, growing: false };

  const second = listRuns(exec, sha);
  if (second.problem !== null) return { answers: [], problem: second.problem, growing: false };

  const firstIds = first.runs.map((run) => String(run?.databaseId));
  const secondIds = second.runs.map((run) => String(run?.databaseId));
  if (firstIds.length !== secondIds.length || firstIds.some((id, index) => id !== secondIds[index])) {
    return { answers: [], problem: null, growing: true };
  }

  const answers = [];
  for (const run of first.runs) {
    if (run?.status !== 'completed') {
      answers.push({ run, jobs: [] });
      continue;
    }
    const viewed = exec(['run', 'view', String(run.databaseId), '--json', 'jobs']);
    // An unreadable view answers nothing: a synthetic empty job list would let a run whose own
    // conclusion is a failure take the no-job branch and become exit 1 without its matrix ever read.
    if (!viewed.ok) {
      return { answers, problem: describe('gh run view', viewed), growing: false };
    }
    let jobs;
    try {
      const parsed = JSON.parse(viewed.stdout);
      jobs = Array.isArray(parsed?.jobs) ? parsed.jobs : [];
    } catch {
      return { answers, problem: 'gh run view printed something that is not JSON', growing: false };
    }
    answers.push({ run, jobs });
    // A confirmed failure decides the set: nothing a later view says can turn it green, so the wait
    // stops paying for views it cannot use.
    if (decideGate({ run, jobs }).code === FAIL) break;
  }
  // A passing answer is the only one a new run can falsify: an unknown answer polls again and a failure
  // is not undone by another run. Only before `passed` is the list read once more, and never beside a
  // failure, so a `growing` flag cannot mask one. A run created after this last read is the residual
  // window every single read has.
  if (decideRuns(answers).code === PASS) {
    const third = listRuns(exec, sha);
    if (third.problem !== null) return { answers: [], problem: third.problem, growing: false };
    const thirdIds = third.runs.map((run) => String(run?.databaseId));
    if (thirdIds.length !== firstIds.length || thirdIds.some((id, index) => id !== firstIds[index])) {
      return { answers: [], problem: null, growing: true };
    }
  }
  return { answers, problem: null, growing: false };
}

/**
 * Polls until the gate is decided or the attempts run out. A timeout returns `UNKNOWN` and never
 * `FAIL`: "I could not find out" is not "it broke", and collapsing the two is the defect this command
 * exists to prevent. A job that needs a human — approval, or a stale run — returns at once, because
 * spending the budget on a state waiting cannot change is a message the reader would wait out for
 * nothing.
 *
 * @param {{ sha: string, exec: Function, sleep: (ms: number) => Promise<void>, out: { write: Function }, timeoutSeconds?: number, intervalSeconds?: number }} options
 * @returns {Promise<number>}
 */
export async function wait({
  sha,
  exec,
  sleep,
  out,
  timeoutSeconds = DEFAULT_TIMEOUT_SECONDS,
  intervalSeconds = DEFAULT_INTERVAL_SECONDS,
}) {
  const interval = Math.max(1, intervalSeconds);
  const attempts = Math.max(0, Math.ceil(Math.max(1, timeoutSeconds) / interval));

  let verdict = decideRuns([]);
  let lastReason = null;
  let lastProblem = null;
  // The budget is a deadline as well as a count: a poll that spends seconds in its children must not
  // turn a 900-second wait into one that outlives it.
  const began = Date.now();
  const budgetMs = Math.max(1, timeoutSeconds) * 1000;
  for (let attempt = 0; attempt <= attempts; attempt += 1) {
    if (attempt > 0 && Date.now() - began >= budgetMs) break;
    const answer = query(exec, sha);
    lastProblem = answer.problem ?? null;

    const answered = answer.answers.length > 0 ? decideRuns(answer.answers) : null;
    if (answer.problem !== null && !(answered !== null && answered.code === FAIL)) {
      verdict = { code: UNKNOWN, state: 'unknown', reason: answer.problem, lines: [] };
    } else if (answer.growing) {
      verdict = { code: UNKNOWN, state: 'unknown', reason: 'the set of runs is still growing', lines: [] };
    } else {
      verdict = answered ?? decideRuns([]);
    }

    if (verdict.code !== UNKNOWN || verdict.stuck === true) {
      out.write(`wait-for-ci  ${sha}  ·  ${verdict.reason}\n`);
      for (const line of verdict.lines) out.write(`${line}\n`);
      if (verdict.stuck === true) {
        out.write(
          'wait-for-ci: unknown — a job or run needs approval, or is stale; waiting will not change it\n',
        );
      } else {
        out.write(`wait-for-ci: ${verdict.state}\n`);
      }
      return verdict.code;
    }

    // A wait that prints nothing is indistinguishable from a hang, which is how a 15-minute default
    // looked like a stuck command the first time this ran. One line per change of answer, no line for
    // a repeated one. When the call itself failed, that is the answer: a progress line saying "no run
    // yet" while `gh` is answering 401 is the message that sends a reader to wait for nothing.
    const shown = answer.problem ?? verdict.reason;
    if (shown !== lastReason) {
      out.write(`wait-for-ci  ${sha}  ·  ${shown}\n`);
      lastReason = shown;
    }

    if (attempt < attempts) await sleep(interval * 1000);
  }

  // The last answer is kept: a timeout on a run that was still going names the run, and a timeout
  // with no run at all says so instead of blaming the matrix. When a call itself failed, that is what
  // is named: "no run for this commit yet" sends a reader to wait for something that will never come.
  const exhausted = lastProblem === null ? verdict.reason : `${lastProblem} (the last attempt)`;
  out.write(`wait-for-ci  ${sha}  ·  ${exhausted}\n`);
  for (const line of verdict.lines) out.write(`${line}\n`);
  out.write(
    `wait-for-ci: unknown — gave up after ${timeoutSeconds}s; this is not a failure, ask the API again\n`,
  );
  return UNKNOWN;
}

/**
 * The command line: `node scripts/wait-for-ci.js <commit> [--timeout <seconds>] [--interval <seconds>]`.
 *
 * The commit is resolved through `git rev-parse` before it reaches the API, because `gh run list
 * --commit` matches nothing for an abbreviated SHA — it answers an empty list, which this command
 * would read as "no run yet" and wait out the whole timeout for. That is what happened on the first
 * run of this script against its own merge commit.
 *
 * A full 40-character sha is passed through unresolved, because the API matches it even for a commit
 * this clone does not have: after a merge that exists only on the remote, `git rev-parse` fails and
 * the fallback used to hand the abbreviated form to a query that cannot match. Anything else the
 * clone cannot resolve is refused before the first query: the same exit 2, in one line, instead of a
 * budget spent proving that an unmatchable query matches nothing.
 *
 * @param {{ argv?: string[], exec?: Function, sleep?: Function, out?: { write: Function }, resolveSha?: (arg: string) => string }} [deps]
 * @returns {Promise<number>}
 */
export async function run(deps = {}) {
  const argv = deps.argv ?? process.argv.slice(2);
  const out = deps.out ?? process.stdout;

  const option = (name, fallback) => {
    const index = argv.indexOf(`--${name}`);
    if (index === -1) return fallback;
    const value = Number(argv[index + 1]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };

  // One budget for the wait and for each child it starts, so a stalled `gh` cannot outlive the wait
  // that is supposed to end it.
  const childTimeoutMs = option('timeout', DEFAULT_TIMEOUT_SECONDS) * 1000;

  const exec =
    deps.exec ??
    ((args) => {
      const result = spawnSync('gh', args, childOptions(childTimeoutMs));
      return { ok: result.status === 0, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
    });
  const sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const resolveSha =
    deps.resolveSha ??
    ((argument) => {
      const result = spawnSync(
        'git',
        ['rev-parse', '--verify', `${argument}^{commit}`],
        childOptions(childTimeoutMs),
      );
      return result.status === 0 ? result.stdout.trim() : argument;
    });

  const positional = argv.filter((argument, index) => {
    if (argument.startsWith('--')) return false;
    const previous = argv[index - 1];
    return previous !== '--timeout' && previous !== '--interval';
  });
  const sha = positional[0];

  if (typeof sha !== 'string' || sha === '') {
    out.write('wait-for-ci: a commit is required: node scripts/wait-for-ci.js <commit>\n');
    return UNKNOWN;
  }

  const target = FULL_SHA.test(sha) ? sha : resolveSha(sha);
  if (!FULL_SHA.test(target)) {
    out.write(
      `wait-for-ci: ${sha} is not in this clone, and gh run list --commit cannot match an abbreviated sha: ` +
        'git fetch origin, or pass the full 40-character sha\n',
    );
    return UNKNOWN;
  }

  return wait({
    sha: target,
    exec,
    sleep,
    out,
    timeoutSeconds: option('timeout', DEFAULT_TIMEOUT_SECONDS),
    intervalSeconds: option('interval', DEFAULT_INTERVAL_SECONDS),
  });
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const code = await run();
  process.exitCode = code;
}
