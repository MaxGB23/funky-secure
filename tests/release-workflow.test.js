import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { catalog } from '../src/rules/index.js';
import { parseWorkflow } from '../src/lib/workflows.js';
import { checkPackList, checkRuleDocs, checkTag } from '../scripts/release-guard.js';
import { readStage, stageSummary } from '../scripts/stage-report.js';

const ROOT = join(import.meta.dirname, '..');
const RELEASE = join(ROOT, '.github', 'workflows', 'release.yml');
const PACKAGE = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

/**
 * A report file as `npm stage publish` leaves one: the gate's own lines, then npm's JSON, because
 * `prepublishOnly` inherits the stage's stdout. A fixture that carries the JSON alone models the shape a
 * runner with `ignore-scripts` on produces, which the reader refuses (S2).
 * @param {string} json
 * @returns {string}
 */
function gated(json) {
  return [
    'release-guard: the tag and the packed files agree with the contract',
    'pack-guard: the packed set is the files contract',
    json,
  ].join('\n');
}

/**
 * The packed set section 14 of the contract names, in that order (S1). The root README is written
 * `./README.md` because npm reads an unanchored `README.md` in `files` as a basename glob and packs
 * `docs/README.md` and `docs/images/README.md` with it (measured with npm 11.15.0); the development
 * record stays in the repository, so the anchor is what keeps the packed set the stated one.
 */
const PACKED_SET = [
  'bin/',
  'src/',
  'skills/',
  'docs/cli.md',
  'docs/guide.md',
  'docs/concept.md',
  'docs/rules/',
  'docs/learn/',
  'docs/images/diagram.jpg',
  './README.md',
  'LICENSE',
];

/** Every `docs/rules/<id>.md` the catalog promises a reader (S1, S5). */
const RULE_PAGES = catalog.filter((rule) => typeof rule.docs === 'string').map((rule) => rule.docs);

/** The indented block under a top-level key, comments at column 0 included. */
function topLevelBlock(text, key) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (start === -1) return null;
  const block = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== '' && !/^[\s#]/.test(line)) break;
    block.push(line);
  }
  return block.join('\n');
}

/** The release workflow's steps in order, read by the product own reader. */
function releaseSteps() {
  const parsed = parseWorkflow(readFileSync(RELEASE, 'utf8'));
  assert.equal(parsed.ok, true, 'the release workflow must be readable by the product own reader');
  return parsed.jobs.flatMap((job) => job.steps ?? []);
}

/** Everything the release workflow would execute, in order. */
function releaseCommands(steps) {
  return steps.map((step) => step.run ?? '').join('\n');
}

test('the release workflow exists', () => {
  assert.doesNotThrow(() => readFileSync(RELEASE, 'utf8'), 'no release workflow: nothing may publish');
});

test('publication is reachable only from a version tag, never from a pull request', () => {
  const text = readFileSync(RELEASE, 'utf8');
  const on = topLevelBlock(text, 'on');

  assert.match(on, /^\s+push:/m, 'the release runs on a push');
  assert.match(on, /^\s+tags:\s*\[?'?v\*'?\]?\s*$/m, 'the push must be a v* tag');
  assert.doesNotMatch(on, /pull_request/, 'a pull request must never reach the publish job');
  assert.doesNotMatch(on, /branches:/, 'a branch push must never reach the publish job');
});

test('the publish job alone may mint an OIDC token, and no npm token exists', () => {
  const text = readFileSync(RELEASE, 'utf8');

  assert.equal((text.match(/id-token:\s*write/g) ?? []).length, 1, 'id-token: write belongs here once');
  for (const token of ['NPM_TOKEN', 'NODE_AUTH_TOKEN', '_authToken', 'npm_token']) {
    assert.doesNotMatch(text, new RegExp(token), `the release must not reference ${token}`);
  }
});

test('every action in the release workflow is pinned to a commit sha', () => {
  const parsed = parseWorkflow(readFileSync(RELEASE, 'utf8'));
  assert.equal(parsed.ok, true, 'the release workflow must be readable by the product own reader');

  const uses = parsed.jobs.flatMap((job) => (job.steps ?? []).map((step) => step.uses).filter(Boolean));
  assert.ok(uses.length > 0, 'the release workflow runs at least one action');
  for (const value of uses) {
    assert.match(value, /^[^@\s]+@[0-9a-f]{40}$/, `${value} is not pinned to a commit sha`);
  }
});

/**
 * The npm that builds the bytes is pinned exactly, and not below the floor the contract names. Both
 * halves matter and neither replaces the other: `^11.15.0` resolved to whatever 11.x was newest on the
 * day — the run that built 0.16.0 installed 11.21.3 — so two releases could be packed by two npms, and
 * an npm that changes an output shape between them is exactly what cost a gate step in 0.16.0. Pinning
 * an action by sha and pinning the tool it installs are the same discipline at two layers.
 */
test('the npm that builds the artifact is an exact version, at or above the floor the contract names', () => {
  const install = readFileSync(RELEASE, 'utf8')
    .split('\n')
    .map((line) => line.match(/^\s*run:\s*npm install --global npm@(\S+)\s*$/))
    .find(Boolean);

  assert.ok(install, 'the release must install the npm that can stage');
  const version = install[1];
  assert.match(
    version,
    /^\d+\.\d+\.\d+$/,
    `the release installs npm@${version}, which is a range: two releases would be built by different npms`,
  );

  const floor = readFileSync(join(ROOT, 'docs', 'delivery.md'), 'utf8').match(
    /exists from npm (\d+\.\d+\.\d+)/,
  )?.[1];
  assert.ok(floor, 'docs/delivery.md §17.2 must name the npm floor this test compares against, in the sentence that carries `exists from npm`');
  assert.ok(
    compared(version, floor) >= 0,
    `npm@${version} is below the ${floor} floor docs/delivery.md §17.2 names`,
  );
});

/** Three numeric parts compared in order; the sign is all the floor check reads. */
function compared(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

test('the release stages the version, and cannot publish it directly', () => {
  const commands = releaseCommands(releaseSteps());

  assert.match(commands, /npm stage publish/, 'the release must stage the tarball, not publish it');
  assert.doesNotMatch(commands, /npm\s+publish\b/, '`npm publish` must be unreachable from the workflow');
  assert.match(commands, /node scripts\/release-guard\.js --tag/, 'the workflow must pass the tag to the guard');
  assert.ok(
    commands.indexOf('release-guard.js --tag') < commands.indexOf('npm stage publish'),
    'the tag check must run before the stage',
  );
});

test('the stage id reaches the step summary, because approval happens after the job (S4)', () => {
  const steps = releaseSteps();
  const stage = steps.find((step) => (step.run ?? '').includes('npm stage publish'));
  assert.ok(stage, 'no step runs `npm stage publish`');

  assert.match(stage.run, /--json/, 'the stage id is machine-readable only in the --json output');
  assert.doesNotMatch(stage.run, /--provenance/, 'provenance is the registry decision now, not a flag this job passes');

  const reported = steps.find((step) => (step.run ?? '').includes('scripts/stage-report.js'));
  assert.ok(reported, 'the same step must read the id out of the report it wrote');
  assert.ok(
    reported.run.indexOf('stage-report.js') > reported.run.indexOf('npm stage publish'),
    'the report is read after the stage that produced it',
  );
  const script = readFileSync(join(ROOT, 'scripts', 'stage-report.js'), 'utf8');
  assert.match(
    script,
    /GITHUB_STEP_SUMMARY/,
    'approval happens after the job: the id must outlive it in the summary',
  );
});

test('the id npm reports is read where npm writes it, under the package name', () => {
  const measured = gated(
    JSON.stringify({
      'funky-secure': {
        id: 'funky-secure@0.10.2',
        name: 'funky-secure',
        version: '0.10.2',
        filename: 'funky-secure-0.10.2.tgz',
        stageId: '775c451f-46d5-4d77-b420-e40f0300d829',
      },
    }),
  );

  const read = readStage(measured);
  assert.equal(read.ok, true, read.problems.join('; '));
  assert.equal(read.id, '775c451f-46d5-4d77-b420-e40f0300d829', 'the id is one level down, under the name');
  assert.equal(read.name, 'funky-secure');
  assert.equal(read.version, '0.10.2');

  const flat = readStage(gated(JSON.stringify({ name: 'p', version: '1.0.0', stageId: 'abc' })));
  assert.equal(flat.ok, true, 'a flattened report is read, so a future npm cannot silence the id');
  assert.equal(flat.id, 'abc');
});

test('a report without an id is refused, naming what it could not find', () => {
  const missing = readStage(JSON.stringify({ 'funky-secure': { name: 'funky-secure', version: '0.10.2' } }));
  assert.equal(missing.ok, false, 'an unreported stage must not reach the summary');
  assert.match(missing.problems[0], /stageId/, 'the problem names what is missing');

  const notJson = readStage('not json');
  assert.equal(notJson.ok, false);
  assert.match(notJson.problems[0], /not JSON/);
});

test('the report is read from the last JSON document, because the gate writes to the same stdout', () => {
  const polluted = [
    '> funky-secure@0.10.2 prepublishOnly',
    '> node --test && node bin/funky-secure.js scan --scope repo --fail-on warn',
    '',
    '✔ a rule passes (0.42ms)',
    'ℹ tests 597',
    '',
    'release-guard: the tag and the packed files agree with the contract',
    'pack-guard: the packed set is the files contract',
    '',
    JSON.stringify(
      {
        'funky-secure': {
          id: 'funky-secure@0.10.2',
          name: 'funky-secure',
          version: '0.10.2',
          stageId: '757255bf-6422-4c38-97f8-e6c2dcbfa201',
        },
      },
      null,
      2,
    ),
    '',
  ].join('\n');

  const read = readStage(polluted);
  assert.equal(read.ok, true, read.problems.join('; '));
  assert.equal(
    read.id,
    '757255bf-6422-4c38-97f8-e6c2dcbfa201',
    'the id survives the gate output npm inherits onto the same stdout',
  );
  assert.equal(read.version, '0.10.2');
});

/**
 * The silent half of the failure this batch exists for (S2): `npm stage publish` runs `prepublishOnly`
 * with its stdio inherited, so a report from a stage that ran the gate carries the gate's own lines —
 * and this reader found the stage id and exited 0 over a report that carried none of them. A runner with
 * `ignore-scripts` on answers exactly that shape: one second, exit 0, `prepublishOnly` named zero times,
 * a queued candidate and a green job.
 */
test('a report that carries the stage id and no gate output is refused (S2)', () => {
  const id = '775c451f-46d5-4d77-b420-e40f0300d829';
  const document = JSON.stringify({
    'funky-secure': { id: 'funky-secure@0.10.2', name: 'funky-secure', version: '0.10.2', stageId: id },
  });

  const ungated = readStage(document);
  assert.equal(ungated.ok, false, 'the id alone is not enough: the checks the release depends on must have run');
  assert.match(ungated.problems[0], /no gate output/, 'the problem says what the report carries none of');
  assert.equal(ungated.id, null, 'nothing is reported from a stage nobody checked');

  const guarded = [
    '> funky-secure@0.10.2 prepublishOnly',
    'release-guard: the tag and the packed files agree with the contract',
    'pack-guard: the packed set is the files contract',
    document,
  ].join('\n');

  const passing = readStage(guarded);
  assert.equal(passing.ok, true, passing.problems.join('; '));
  assert.equal(passing.id, id, 'a report that carries the gate is read exactly as before');
  assert.equal(passing.version, '0.10.2');
});

/**
 * The report reader matches text this repository prints, and those two sentences are retyped in
 * `scripts/stage-report.js` rather than derived from the scripts that print them. A reword in either
 * guard would then leave the reader looking for a sentence nothing writes, and the first stage after
 * the reword would answer `the report carries no gate output` on a release that ran the whole gate:
 * a red release and no failing test. So the copy is compared with the script that owns it, here, and a
 * reword fails the suite instead. The guards are read, never run: the sentence is a string in the
 * source before anything spawns.
 */
test('the gate sentences the report reader matches are the ones the guards print (S2)', () => {
  const report = readFileSync(join(ROOT, 'scripts', 'stage-report.js'), 'utf8');
  const declared = report.match(/const GATE_LINES = \[([\s\S]*?)\n\];/);
  assert.ok(declared, 'scripts/stage-report.js must declare GATE_LINES where this test reads it');

  const lines = [...declared[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.equal(lines.length, 2, 'the reader is written against the two passes the release gate prints');

  for (const line of lines) {
    const owner = line.split(':')[0];
    const source = readFileSync(join(ROOT, 'scripts', `${owner}.js`), 'utf8');
    assert.ok(
      source.includes(`'${line}\\n'`),
      `scripts/${owner}.js no longer prints "${line}", which scripts/stage-report.js still reads for`,
    );
  }
});

test('the summary is the one a maintainer needs to approve, and it outlives the job', () => {
  const text = stageSummary({
    name: 'funky-secure',
    version: '0.10.2',
    id: '775c451f-46d5-4d77-b420-e40f0300d829',
  });

  assert.match(text, /funky-secure@0\.10\.2 is staged/);
  assert.match(text, /775c451f-46d5-4d77-b420-e40f0300d829/);
  assert.match(text, /npm stage approve 775c451f-46d5-4d77-b420-e40f0300d829/, 'the approve command is copied, not retyped');
});

test('the job installs the npm that has a stage command, before it stages (S3)', () => {
  const steps = releaseSteps();
  const install = steps.findIndex((step) => /npm\s+install\s+--global\s+npm@/.test(step.run ?? ''));
  assert.notEqual(
    install,
    -1,
    'Node 24 bundles npm 11.13.0, which has no `stage` command: the job must install npm explicitly',
  );

  const [, major, minor] = steps[install].run.match(/npm@\^?(\d+)\.(\d+)\.\d+/);
  assert.ok(
    Number(major) > 11 || (Number(major) === 11 && Number(minor) >= 15),
    `npm ${major}.${minor} predates the stage command, which arrived in 11.15.0`,
  );

  const stage = steps.findIndex((step) => (step.run ?? '').includes('npm stage publish'));
  assert.ok(stage > install, 'the upgrade must run before the stage, not after it');
});

test('prepublishOnly runs the suite, the self-scan and the packed-file check', () => {
  const script = PACKAGE.scripts.prepublishOnly;

  assert.equal(typeof script, 'string', 'package.json declares no prepublishOnly gate');
  for (const required of ['node --test', 'scan --scope repo --fail-on warn', 'scripts/release-guard.js']) {
    assert.ok(script.includes(required), `prepublishOnly does not run ${required}`);
  }
});

test('a tag is accepted only when it names the package version', () => {
  assert.deepEqual(checkTag('v0.2.0', '0.2.0'), { ok: true, problems: [] });
  assert.match(checkTag('v0.2.1', '0.2.0').problems[0], /v0\.2\.1 does not name version 0\.2\.0/);
  assert.match(checkTag('0.2.0', '0.2.0').problems[0], /not vX\.Y\.Z/);
  assert.equal(checkTag('v0.2.0-rc.1', '0.2.0-rc.1').ok, true, 'a prerelease tag names a prerelease version');
});

test('the packed file list is the files contract, and nothing else', () => {
  const allowed = PACKAGE.files;

  assert.deepEqual(
    checkPackList(
      [
        'package.json',
        'LICENSE',
        'README.md',
        'bin/funky-secure.js',
        'src/cli.js',
        'skills/funky-secure/SKILL.md',
        'docs/cli.md',
        'docs/rules/exact-versions.md',
        'docs/images/diagram.jpg',
      ],
      allowed,
    ),
    { ok: true, problems: [] },
  );

  for (const unwanted of [
    'tests/cli.test.js',
    'odd/tasks/funky-secure-v0.2.md',
    '.env',
    'node_modules/x/index.js',
    'pnpm-lock.yaml',
    'docs/spec/layout.md',
    'docs/architecture.md',
    'docs/decisions.md',
  ]) {
    const { ok, problems } = checkPackList(['package.json', unwanted], allowed);
    assert.equal(ok, false, `${unwanted} must not ship`);
    assert.match(problems[0], /must not ship/);
  }
});

test('a packed set missing a page the catalog declares fails, naming the rule and the page (S5)', () => {
  const packed = ['package.json', 'bin/funky-secure.js', 'src/cli.js', 'docs/cli.md'];
  const { ok, problems } = checkRuleDocs(packed);

  assert.equal(ok, false, 'a package that names a document it does not contain must not ship');
  assert.equal(problems.length, RULE_PAGES.length, 'every page the catalog declares is checked');

  const page = RULE_PAGES[0];
  const named = problems.find((problem) => problem.includes(page));
  assert.ok(named, `no problem names the missing page ${page}`);
  assert.match(named, new RegExp(catalog[0].id), 'the problem must name the rule that lost its page');

  const dropped = checkRuleDocs([...packed, ...RULE_PAGES].filter((entry) => entry !== page));
  assert.equal(dropped.ok, false);
  assert.equal(dropped.problems.length, 1, 'only the page that was dropped is reported');
});

test('the files contract covers every rule page the catalog declares (S1, S5)', () => {
  assert.deepEqual(PACKAGE.files, PACKED_SET, 'the packed set is section 14 of the contract, in order');

  for (const page of RULE_PAGES) {
    assert.deepEqual(
      checkPackList(['package.json', page], PACKAGE.files),
      { ok: true, problems: [] },
      `${page} is declared by a rule and left out of package.json files`,
    );
  }

  assert.deepEqual(checkRuleDocs(['package.json', ...RULE_PAGES]), { ok: true, problems: [] });
});

test('the packed set is the stated one, so the development record stays in the repository (S1)', () => {
  assert.deepEqual(checkPackList(['package.json', 'README.md', 'LICENSE'], PACKAGE.files), {
    ok: true,
    problems: [],
  });

  for (const page of ['docs/README.md', 'docs/images/README.md', 'docs/spec/layout.md']) {
    const { ok, problems } = checkPackList(['package.json', page], PACKAGE.files);
    assert.equal(ok, false, `${page} must not ship`);
    assert.match(problems[0], /must not ship/);
  }
});

test('npm pack is bounded, because the release guard is the worst place to wait forever', async () => {
  const { packOptions } = await import('../scripts/release-guard.js');
  const options = packOptions();

  // `npm pack --dry-run` can reach the registry. Without a ceiling a network stall holds the job that
  // decides whether a tag may produce a release.
  assert.equal(typeof options.timeout, 'number');
  assert.ok(options.timeout > 0);
  assert.equal(options.encoding, 'utf8');
  assert.equal(options.cwd, packOptions().cwd, 'the guard packs the repository root');
});
