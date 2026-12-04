/**
 * R9 — `no-bot-auto-merge`: can a dependency update reach the default branch without a human
 * reading it? (RFC 8.2 R9, E6, 4.6)
 *
 * Two independent signals. The configuration signal is the `info` finding the spec asks for: one
 * `fail` carrying `bot-config-present`, whose severity the rule's state table lowers to `info` in
 * both presets, so it is reported, counted and printed and never fails a run at the default
 * threshold. The merge path is attributed through the structural reader, so a step belongs to the
 * job that runs it.
 *
 * Every finding carries the state table's selecting key, because the table selects per rule: a
 * finding that omitted it would make `findingSeverity` throw instead of silently keeping the lenient
 * pair (9.2). The configuration finding carries `botConfig: true`; every other one, skips included,
 * carries `false`.
 *
 * Every failure carries the edit that removes the path (S4). No shell command deletes a step from a
 * workflow, so the remediation is the `manual` edit itself, naming the file and the line, and it is
 * never empty (RFC 4.6).
 */

import { repoSkipMessage } from '../lib/scope.js';
import { parseWorkflow } from '../lib/workflows.js';

const BOT_ACTOR = /dependabot\[bot\]|renovate\[bot\]/i;

/** The automerge actions RFC 8.2 R9 names. */
const AUTOMERGE_ACTIONS = new Set([
  'peter-evans/enable-pull-request-automerge',
  'pascalgn/automerge-action',
  'alexwilson/enable-github-automerge-action',
  'reitermarkus/automerge',
]);

/** The rule, stated in the message whenever the answer is clean. */
const MERGE_RULE = 'an update is merged by a person after reading the diff and running the gate';

/**
 * The action the configuration finding prints, in its own words (0043 D2).
 *
 * R9's Remediation says the message states the rule and the finding carries no automatic fix, so the
 * command names what a person does about a configured bot instead of repeating the message's tail: a
 * sentence printed under an arrow immediately below itself reads as a rendering defect, not as an
 * action. The finding is a `fail`, so it keeps a remediation (`docs/spec/report.md` §10.1) and
 * `kind: 'manual'` — I-20 in `docs/decisions.md` reserves `{ kind: 'none' }` for `pass` and `skip`.
 */
const REVIEW_ACTION = 'review each automated update before merging it: read the diff and run the gate';

/**
 * @param {string} code
 * @param {string} reason
 */
function skip(code, reason) {
  return {
    status: 'skip',
    code,
    message: `skipped: ${reason}`,
    probeUnavailable: true,
    evidence: { botConfig: false },
  };
}

/**
 * The remediation of an automatic merge path (S4): the edit that removes it, at the exact place the
 * finding points to. A workflow step is not removable by a command, so the action names the file and
 * the line instead of leaving the field empty.
 * @param {string} path repo-relative workflow path
 * @param {number | undefined} line 1-based line of the step
 * @param {string} action what to delete there
 * @returns {{ kind: string, command: string }}
 */
function editStep(path, line, action) {
  const at = Number.isInteger(line) ? `${path}:${line}` : path;
  return { kind: 'manual', command: `edit ${at} and ${action}` };
}

/** @param {object} job a job from the structural reader */
function mentionsBot(job) {
  return BOT_ACTOR.test(job.name ?? '') || BOT_ACTOR.test(job.condition ?? '');
}

/**
 * `gh pr merge` with `--auto` or `--merge`, anywhere in a run body.
 * @param {string | null} run
 * @returns {boolean}
 */
function mergesWithGh(run) {
  if (typeof run !== 'string') return false;
  if (!/gh\s+pr\s+merge/.test(run)) return false;
  return /(?:^|[\s;|&])--(?:auto|merge)(?=$|[\s;|&])/m.test(run);
}

/**
 * A `uses` value that runs a known automerge action, whatever ref it is pinned to.
 * @param {string | null} uses
 * @returns {boolean}
 */
function automergeAction(uses) {
  if (typeof uses !== 'string' || uses === '') return false;
  const at = uses.indexOf('@');
  const name = (at === -1 ? uses : uses.slice(0, at)).toLowerCase();
  return AUTOMERGE_ACTIONS.has(name);
}

export default {
  id: 'no-bot-auto-merge',
  title: 'No dependency update is merged automatically',
  label: 'Bot auto-merge',
  scope: ['repo'],
  targets: ['ci'],
  friction: 0,
  severity: { baseline: 'error', strict: 'error' },
  severityWhen: [
    {
      state: 'config-present',
      evidence: 'botConfig',
      is: true,
      severity: { baseline: 'info', strict: 'info' },
    },
  ],
  question: 'Can a dependency update reach the default branch without a human reading it?',
  detection:
    'Two independent signals. Configuration: a bot configuration present is one fail carrying ' +
    'bot-config-present, one finding for the configuration as a whole, whose severity the state ' +
    'table lowers to info in both presets; every finding of the rule carries the selecting key, ' +
    'botConfig. The configurations are the files the tools read: renovate.json, renovate.jsonc and ' +
    'renovate.json5 at the root, the same three under .github/ and under .gitlab/, .renovaterc, ' +
    '.renovaterc.json, .renovaterc.jsonc and .renovaterc.json5, .github/dependabot.yml and ' +
    '.github/dependabot.yaml, and the renovate key inside the root package.json, which the finding ' +
    'names package.json#renovate. Presence is the whole signal and the file is never parsed, so a ' +
    'configuration reading "enabled": false is reported as configured. Merge path, through the ' +
    'structural reader: gh pr merge with --auto or --merge, or a known automerge action, in a job ' +
    'whose if/name names dependabot[bot] or renovate[bot] (automerge-for-bot). The ' +
    'pull_request_target hazard is R11\'s, not this rule\'s: this rule asks whether an update can ' +
    'merge unread, and a head checkout under that trigger is neither an update nor a merge. ' +
    'An unparseable workflow skips.',
  evidence:
    'For automerge-for-bot: the job, the step index and the offending run or uses. For the ' +
    'configuration signal: the bot files found. Every finding carries botConfig, which is the key ' +
    'the state table selects on.',
  remediation:
    'None automatic. There is nothing to write: removing an automation is a review decision. The ' +
    'message states the rule — an update is merged by a person after reading the diff and running the ' +
    'gate — and the action names the review in its own words, so the same sentence is never printed ' +
    'twice (0043).',
  limits:
    'Only the four listed automerge actions are recognized, and the bot condition is matched ' +
    'textually in the job if/name. Whether a human actually read the diff is not observable: the ' +
    'rule proves no automation path is declared. The configuration signal is presence only — the ' +
    'rule proves a bot is configured, not that it merges by itself, and what the file says about ' +
    'automerge is not read. A workflow the reader cannot attribute is skipped per file; the rule ' +
    'never guesses from a line scan.',
  docs: 'docs/rules/no-bot-auto-merge.md',

  /**
   * @param {object} ctx the resolved context of `src/lib/targets.js`
   * @returns {Array<object>} findings
   */
  detect(ctx) {
    const repo = ctx.repo;
    if (!repo) {
      return [
        {
          status: 'skip',
          code: 'no-repo',
          message: repoSkipMessage(ctx),
          probeUnavailable: true,
          evidence: { botConfig: false },
        },
      ];
    }

    const botFiles = repo.botFiles ?? [];
    const findings = [];

    for (const file of repo.workflows ?? []) {
      const parsed = parseWorkflow(file.text);
      if (!parsed.ok) {
        findings.push({
          status: 'skip',
          code: 'unparseable-workflow',
          path: file.path,
          message: `skipped: unparseable workflow — ${parsed.detail}`,
          evidence: { reason: parsed.reason, botConfig: false },
        });
        continue;
      }

      for (const job of parsed.jobs) {
        if (mentionsBot(job)) {
          for (const step of job.steps) {
            if (mergesWithGh(step.run)) {
              findings.push({
                status: 'fail',
                code: 'automerge-for-bot',
                path: file.path,
                line: step.line,
                message: `job "${job.id}" runs gh pr merge for a bot actor; ${MERGE_RULE}`,
                evidence: { job: job.id, step: step.index, run: step.run, botConfig: false },
                remediation: editStep(file.path, step.line, 'delete the automatic merge step'),
              });
              continue;
            }
            if (automergeAction(step.uses)) {
              findings.push({
                status: 'fail',
                code: 'automerge-for-bot',
                path: file.path,
                line: step.line,
                message: `job "${job.id}" runs an automerge action for a bot actor; ${MERGE_RULE}`,
                evidence: { job: job.id, step: step.index, uses: step.uses, botConfig: false },
                remediation: editStep(file.path, step.line, 'delete the automerge action step'),
              });
            }
          }
        }
      }
    }

    const workflowUnreadable = findings.some(
      (finding) => finding.status === 'skip' && finding.code === 'unparseable-workflow',
    );

    if (botFiles.length > 0 && !workflowUnreadable) {
      findings.push({
        status: 'fail',
        code: 'bot-config-present',
        target: 'repo-root',
        message:
          `automated updates configured (${botFiles.join(', ')}); ${MERGE_RULE}`,
        evidence: { files: [...botFiles], botConfig: true },
        // Nothing to write: the action is the review the rule asks for, printed in its own words so an
        // `info` finding still tells a reader what to do about it (0043 D2).
        remediation: { kind: 'manual', command: REVIEW_ACTION },
      });
    } else if (findings.length === 0) {
      findings.push({
        status: 'pass',
        code: 'no-automerge-path',
        message: `no automated update config and no bot merge path; ${MERGE_RULE}`,
        evidence: { botConfig: false },
      });
    }

    return findings;
  },
};
