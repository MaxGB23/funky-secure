import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BUDGET, checkBudget, checkEntriesPresent, checkPackList, isPermitted, packedEntry, run } from '../scripts/pack-guard.js';

const ROOT = join(import.meta.dirname, '..');
const PACKAGE = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

test('a path is permitted by an exact entry, a directory entry, or because npm always packs it', () => {
  const allowed = ['benchs/', 'README.md', 'LICENSE'];

  assert.equal(isPermitted('src/cli.js', ['src/']), true, 'a directory entry covers what is under it');
  assert.equal(isPermitted('README.md', ['README.md']), true, 'an exact entry covers itself');
  assert.equal(isPermitted('./README.md', ['README.md']), true, 'a root anchor is the same path');
  assert.equal(isPermitted('package.json', []), true, 'npm always packs package.json');
  assert.equal(isPermitted('skills/SKILL.md', allowed), false, 'nothing covers an unlisted directory');
  assert.equal(isPermitted('benchs/one.md', allowed), true, 'an unrelated entry does not interfere');
});

test('the leak check names every path the contract does not cover', () => {
  const allowed = ['bin', 'src', 'README.md'];

  assert.deepEqual(checkPackList(['package.json', 'README.md', 'LICENSE', 'bin/cli.js', 'src/lib.js'], allowed), {
    ok: true,
    problems: [],
  });

  for (const unwanted of ['tests/cli.test.js', '.env', 'odd/tasks/x.md', 'node_modules/x/index.js']) {
    const { ok, problems } = checkPackList(['package.json', unwanted], allowed);
    assert.equal(ok, false, `${unwanted} must not ship`);
    assert.match(problems[0], /must not ship: it is not in the files contract/);
  }
});

test('an entry that packed nothing is reported, because it promised something it does not ship', () => {
  const allowed = ['bin', 'src', 'docs/', 'README.md', 'LICENSE'];

  const missing = checkEntriesPresent(['package.json', 'README.md', 'LICENSE', 'bin/cli.js'], allowed);
  assert.equal(missing.ok, false);
  assert.equal(missing.problems.length, 2, 'both src and docs/ packed nothing');
  assert.match(missing.problems[0], /^src is in the files contract and packed nothing$/);
  assert.match(missing.problems[1], /^docs\/ is in the files contract and packed nothing$/);

  assert.deepEqual(checkEntriesPresent(['package.json', 'README.md', 'LICENSE', 'bin/a.js', 'src/b.js', 'docs/c.md'], allowed), {
    ok: true,
    problems: [],
  });
});

test('run reports the packed set against the contract, and a leak fails it', () => {
  const satisfiable = [
    'package.json',
    'README.md',
    'LICENSE',
    ...PACKAGE.files
      .filter((entry) => !['README.md', 'LICENSE'].includes(entry))
      .map((entry) => `${entry.replace(/\/$/, '')}/packed.js`),
  ];

  const tiny = () => ({ size: 0, unpackedSize: 0 });

  const clean = run({ pack: () => satisfiable, sizes: tiny });
  assert.equal(clean.ok, true, clean.problems.join('\n'));

  const leaking = run({ pack: () => [...satisfiable, 'tests/cli.test.js'], sizes: tiny });
  assert.equal(leaking.ok, false);
  assert.match(leaking.problems.join('\n'), /tests\/cli\.test\.js must not ship/);

  const incomplete = run({ pack: () => ['package.json', 'README.md', 'LICENSE'], sizes: tiny });
  assert.equal(incomplete.ok, false);
  assert.match(incomplete.problems.join('\n'), /is in the files contract and packed nothing/);
});

/**
 * The shape npm answers with is npm's to change: 11 writes an array of entries, 12 a map keyed by package
 * name. `pack-smoke.js` met that difference on a release; this file never did, because it resolves a
 * different npm binary — `npm_execpath` first — so the parser is pinned here instead of by luck.
 */
test('the packed entry is read from the array npm 11 writes and the map npm 12 writes', () => {
  const entry = { files: [{ path: 'package.json', size: 10 }], size: 100, unpackedSize: 200 };
  assert.deepEqual(packedEntry(JSON.stringify([entry])), entry);
  assert.deepEqual(packedEntry(JSON.stringify({ 'funky-secure': entry })), entry);
  assert.throws(() => packedEntry(JSON.stringify({ 'funky-secure': { name: 'funky-secure' } })), /no file list/);
  assert.throws(() => packedEntry('not json'), /did not answer with JSON/);
});

test('the ceiling names the number that crossed it, and an unmeasured weight is not a pass', () => {
  assert.equal(checkBudget({ size: BUDGET.size, unpackedSize: BUDGET.unpackedSize }).ok, true);

  const heavy = checkBudget({ size: BUDGET.size + 1, unpackedSize: BUDGET.unpackedSize + 1 });
  assert.equal(heavy.ok, false);
  assert.match(
    heavy.problems.join('\n'),
    new RegExp(`the packed set is ${BUDGET.size + 1} B, above the ${BUDGET.size} B ceiling`),
  );
  assert.match(
    heavy.problems.join('\n'),
    new RegExp(`the unpacked set is ${BUDGET.unpackedSize + 1} B, above the ${BUDGET.unpackedSize} B ceiling`),
  );

  assert.equal(checkBudget({}).ok, false, 'a missing size must not pass');
  assert.match(checkBudget({}).problems.join('\n'), /has no measured size/);
});

test('run fails when the packed set crosses the ceiling, even with a clean contract', () => {
  const satisfiable = [
    'package.json',
    'README.md',
    'LICENSE',
    ...PACKAGE.files
      .filter((entry) => !['README.md', 'LICENSE'].includes(entry))
      .map((entry) => `${entry.replace(/\/$/, '')}/packed.js`),
  ];

  const heavy = run({ pack: () => satisfiable, sizes: () => ({ size: BUDGET.size + 1, unpackedSize: 1 }) });
  assert.equal(heavy.ok, false);
  assert.match(heavy.problems.join('\n'), /above the .* B ceiling/);
});

test('the packed set is asked of npm in JSON, never read from its human output', () => {
  const source = readFileSync(join(ROOT, 'scripts', 'pack-guard.js'), 'utf8');
  const invocation = source.split('\n').find((line) => line.includes("'pack', '--dry-run'"));
  assert.ok(invocation, 'pack-guard no longer runs npm pack');
  assert.match(invocation, /'--json'/, 'the pack call must ask for JSON: a lifecycle script inherits npm_config_json');
});

test('the gate runs from prepublishOnly, where a failure publishes nothing', () => {
  assert.equal(typeof PACKAGE.scripts.prepublishOnly, 'string', 'package.json declares no prepublishOnly gate');
  for (const required of ['node --test', 'scripts/pack-guard.js']) {
    assert.ok(PACKAGE.scripts.prepublishOnly.includes(required), `prepublishOnly does not run ${required}`);
  }
});
