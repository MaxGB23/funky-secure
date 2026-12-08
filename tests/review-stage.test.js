/**
 * The staged artifact is reviewed by a comparison, not by an eye (S4).
 *
 * The comparison is a pure function of one `(sha1, shasum)` pair and two file sets, so the verdict is
 * decided here with no network, no npm and no filesystem: the download, the listing and the pack are
 * git's and npm's, and what they mean is this file's. A difference names the side and the entry it
 * found, because "not equal" tells a maintainer nothing about which file to reject the candidate for.
 *
 * The `shasum` comes out of `npm stage list`, whose output shape is npm's to change: the reader
 * searches the document for the item carrying the stage id instead of assuming where it sits, and the
 * two shapes below are the two npm answers with — JSON on `--json`, and a block of `key: value` lines
 * per stage without it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as reviewStage from '../scripts/review-stage.js';

// The module is taken as a namespace so a name it has not grown yet fails the one test that uses it,
// instead of the whole file at instantiation: a guard observed in RED is observed per test.
const { compareStage, main, stageId, stageItem, stageShasum } = reviewStage;

const SHA1 = 'ecf53461f02008238abeecd0841b36aa5428d8d5';
const OTHER = '0123456789abcdef0123456789abcdef01234567';
const FILES = ['package.json', 'README.md', 'LICENSE', 'bin/funky-secure.js', 'src/cli.js'];

test('two equal inputs pass, wherever the artifact roots its paths', () => {
  assert.deepEqual(compareStage({ sha1: SHA1, shasum: SHA1 }, FILES, FILES), { ok: true, problems: [] });

  // A tarball is rooted at `package/` — npm reads `package/package.json` out of its own downloads —
  // and `npm pack --dry-run` reports the paths under that root, so the root is not a difference.
  const rooted = FILES.map((file) => `package/${file}`);
  assert.deepEqual(compareStage({ sha1: SHA1, shasum: SHA1 }, rooted, FILES), { ok: true, problems: [] });
  assert.deepEqual(
    compareStage({ sha1: SHA1, shasum: SHA1 }, FILES, rooted.map((file) => `./${file}`)),
    { ok: true, problems: [] },
  );

  // The order the two sides list their files in is not a fact about the artifact.
  assert.deepEqual(compareStage({ sha1: SHA1, shasum: SHA1 }, FILES, [...FILES].reverse()), {
    ok: true,
    problems: [],
  });
});

test('a sha1 that is not the shasum the registry reports fails, naming the hash and the side', () => {
  const { ok, problems } = compareStage({ sha1: OTHER, shasum: SHA1 }, FILES, FILES);

  assert.equal(ok, false);
  assert.equal(problems.length, 1, 'one hash difference is one problem');
  assert.match(problems[0], /sha1/, 'the problem names the sha1');
  assert.match(problems[0], new RegExp(OTHER), 'the problem quotes the artifact hash');
  assert.match(problems[0], new RegExp(SHA1), 'the problem quotes the shasum the registry reports');
});

test('an unmeasured hash is not a pass, whichever side is missing', () => {
  const missingArtifact = compareStage({ sha1: '', shasum: SHA1 }, FILES, FILES);
  assert.equal(missingArtifact.ok, false);
  assert.match(missingArtifact.problems.join('\n'), /the artifact carries no sha1/);

  const missingShasum = compareStage({ sha1: SHA1, shasum: undefined }, FILES, FILES);
  assert.equal(missingShasum.ok, false);
  assert.match(missingShasum.problems.join('\n'), /npm stage list reports no shasum/);
});

test('a file on one side only fails, naming the side and the entry', () => {
  const extra = compareStage({ sha1: SHA1, shasum: SHA1 }, [...FILES, 'tests/review-stage.test.js'], FILES);
  assert.equal(extra.ok, false);
  assert.equal(extra.problems.length, 1);
  assert.match(extra.problems[0], /tests\/review-stage\.test\.js is in the artifact and not in npm pack/);

  const absent = compareStage({ sha1: SHA1, shasum: SHA1 }, FILES, [...FILES, 'docs/guide.md']);
  assert.equal(absent.ok, false);
  assert.equal(absent.problems.length, 1);
  assert.match(absent.problems[0], /docs\/guide\.md is in npm pack --dry-run at this commit and not in the artifact/);

  // A path that differs only in its separator or its root anchor is the same path on both sides.
  const same = compareStage({ sha1: SHA1, shasum: SHA1 }, [...FILES], FILES.map((file) => `package/${file}`));
  assert.deepEqual(same, { ok: true, problems: [] });
});

test('one run reports every difference it found, both the hash and each entry', () => {
  const { ok, problems } = compareStage(
    { sha1: OTHER, shasum: SHA1 },
    [...FILES, 'odd/tasks/x.md'],
    ['package.json', 'skills/SKILL.md'],
  );

  assert.equal(ok, false);
  const text = problems.join('\n');
  assert.match(text, /sha1/, 'the hash difference is reported');
  assert.match(text, /odd\/tasks\/x\.md is in the artifact and not in npm pack/, 'the artifact-only entry is reported');
  assert.match(text, /skills\/SKILL\.md is in npm pack --dry-run at this commit and not in the artifact/);
});

test('an empty file set is not a pass, because two empty sets compare equal', () => {
  const empty = compareStage({ sha1: SHA1, shasum: SHA1 }, [], []);
  assert.equal(empty.ok, false);
  assert.match(empty.problems.join('\n'), /the artifact lists no files/);
  assert.match(empty.problems.join('\n'), /npm pack --dry-run reports no files/);
});

test('the shasum is read for the stage id out of the listing npm printed', () => {
  // The JSON document npm 12.2.3 writes for `npm stage list --json`: the `/-/stage` items themselves,
  // whose fields `lib/utils/key-values.js` prints as `id`, `packageName`, `version`, `status`, `shasum`.
  const listing = [
    { id: 'ee6ca53f-6586-4213-8e10-5aff8b09d133', packageName: 'funky-secure', version: '0.16.0', shasum: SHA1, status: 'staged' },
    { id: '11111111-2222-3333-4444-555555555555', packageName: 'funky-secure', version: '0.15.0', shasum: OTHER, status: 'staged' },
  ];

  assert.equal(stageShasum(JSON.stringify(listing, null, 2), listing[0].id), SHA1, 'the entry is chosen by id');
  assert.equal(stageShasum(JSON.stringify(listing, null, 2), listing[1].id), OTHER);
  assert.deepEqual(stageItem(JSON.stringify(listing), listing[1].id), listing[1]);

  // Without `--json` npm writes one block of `key: value` lines per stage, separated by a blank line.
  const human = [
    `id: ${listing[0].id}`,
    'package name: funky-secure',
    'version: 0.16.0',
    `shasum: ${SHA1}`,
    '',
    `id: ${listing[1].id}`,
    'package name: funky-secure',
    'version: 0.15.0',
    `shasum: ${OTHER}`,
    '',
  ].join('\n');
  assert.equal(stageShasum(human, listing[0].id), SHA1);

  // A maintainer with `FORCE_COLOR` set sees the same listing with colour in it, and the colour is not
  // part of the answer.
  const coloured = human.replace('shasum:', '\u001b[36mshasum\u001b[39m:');
  assert.equal(stageShasum(coloured, listing[1].id), OTHER);
});

test('a listing that does not carry the stage id, or its shasum, is refused instead of guessed', () => {
  const listing = [{ id: 'ee6ca53f-6586-4213-8e10-5aff8b09d133', packageName: 'funky-secure', shasum: SHA1 }];

  assert.throws(() => stageShasum(JSON.stringify(listing), '99999999-8888-7777-6666-555555555555'), /reports no stage 9999/);
  assert.throws(() => stageShasum(JSON.stringify([{ id: listing[0].id, version: '0.16.0' }]), listing[0].id), /no shasum for stage/);
  assert.throws(() => stageShasum('No staged packages found.', listing[0].id), /reports no stage/);
});

test('a second stage id is refused instead of reviewed in silence', () => {
  // A review that answers 0 about the first id while the maintainer asked about two is the kind of green
  // nobody can audit. The assertion is on the message, not only the code: without the guard this path
  // also returns 2, but by failing later on the network, which is a different fact.
  const first = 'ee6ca53f-6586-4213-8e10-5aff8b09d133';
  const second = '11111111-2222-4333-8444-555555555555';
  const written = [];
  const original = process.stderr.write;

  process.stderr.write = (chunk) => {
    written.push(String(chunk));
    return true;
  };
  try {
    assert.equal(main([first, second]), 2);
    assert.equal(main([first, '--force']), 2);
  } finally {
    process.stderr.write = original;
  }

  assert.match(written.join(''), /expected one stage id, got 2/);
});

test('a stage id is lowercase, and each refusal names the fact that was measured', () => {
  // The listing lookup is case-sensitive and the ids this repository has seen are lowercase, so an
  // uppercase id is refused for its case instead of for its shape: two refusals, two reasons.
  const id = 'ee6ca53f-6586-4213-8e10-5aff8b09d133';
  assert.equal(stageId(id), id, 'a lowercase id is the id it was given');

  const upper = 'EE6CA53F-6586-4213-8E10-5AFF8B09D133';
  assert.throws(() => stageId(upper), {
    message: `"${upper}" is not a stage id; npm stage ids are lowercase and the lookup is case-sensitive`,
  });

  assert.throws(() => stageId('not-a-stage-id'), {
    message: '"not-a-stage-id" is not a stage id; npm stage ids are UUIDs',
  });
});

test('a non-stage id is refused before the first spawn, on the line it printed before the guard moved', () => {
  // The line and the exit code are the ones `main`'s own shape check printed, byte for byte, so moving
  // the guard is a change of location and not of output. That it answers at all without a session is
  // the ordering proof: a guard at or after the first spawn cannot return here without the network.
  const written = [];
  const original = process.stderr.write;

  process.stderr.write = (chunk) => {
    written.push(String(chunk));
    return true;
  };
  let code;
  try {
    code = main(['not-a-stage-id']);
  } finally {
    process.stderr.write = original;
  }

  assert.equal(code, 2);
  assert.equal(
    written.join(''),
    '\u2716 review-stage: "not-a-stage-id" is not a stage id; npm stage ids are UUIDs\n',
    'the printed line is the one the guard owns',
  );
  // One owner for the shape: the line `main` writes is the line `stageId` throws.
  assert.throws(() => stageId('not-a-stage-id'), {
    message: '"not-a-stage-id" is not a stage id; npm stage ids are UUIDs',
  });
});

test("review's JSDoc promises the codes it returns, and the exit code 2 is main's", () => {
  const source = readFileSync(join(import.meta.dirname, '..', 'scripts', 'review-stage.js'), 'utf8');
  const declaration = source.indexOf('export function review(');
  assert.notEqual(declaration, -1, 'review is still a top-level export');

  const above = source.slice(0, declaration);
  const doc = above.slice(above.lastIndexOf('/**'));
  assert.match(doc, /@returns/, 'the return value is documented');

  const throws = doc.indexOf('@throws');
  const returns = doc.slice(doc.indexOf('@returns'), throws === -1 ? undefined : throws);
  assert.match(returns, /`0`/, 'the passing code is named');
  assert.match(returns, /`1`/, 'the difference code is named');
  assert.doesNotMatch(returns, /`2`/, 'review does not return 2, so it does not promise it');

  assert.notEqual(throws, -1, 'the throw is said with @throws');
  const thrown = doc.slice(throws);
  assert.match(thrown, /main/, "the throw is main's to turn into an exit code");
  assert.match(thrown, /`2`/, "and that exit code is 2");
});
