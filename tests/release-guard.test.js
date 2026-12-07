import assert from 'node:assert/strict';
import test from 'node:test';

import { readPackedFiles } from '../scripts/release-guard.js';

/** The same published files, as the two shapes npm answers `pack --dry-run --json` with. */
const files = [{ path: 'package.json', size: 1200 }, { path: 'src/cli.js', size: 3400 }];

test('the packed file list is read from the array npm 11 answers with', () => {
  const stdout = JSON.stringify([{ id: 'funky-secure@0.16.0', files }]);

  assert.deepEqual(readPackedFiles(stdout), ['package.json', 'src/cli.js']);
});

test('the same file list is read from the map npm 12 answers with', () => {
  // Measured on npm 12.2.3: `npm pack --json` answers with a map keyed by package name, and reading
  // `parsed[0].files` threw `Cannot read properties of undefined (reading 'files')` in the drift leg.
  const stdout = JSON.stringify({ 'funky-secure': { id: 'funky-secure@0.16.0', files } });

  assert.deepEqual(readPackedFiles(stdout), ['package.json', 'src/cli.js']);
});

test('an answer carrying no file list fails by name, never on a property of undefined', () => {
  assert.throws(() => readPackedFiles(JSON.stringify({})), /npm pack reported no file list/);
  assert.throws(() => readPackedFiles('not json'), /did not answer with JSON/);
});
