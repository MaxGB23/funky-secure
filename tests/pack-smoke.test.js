import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as packSmoke from '../scripts/pack-smoke.js';

const { main, packedFilename } = packSmoke;
const ROOT = join(import.meta.dirname, '..');
const PACK_SMOKE = join(ROOT, 'scripts', 'pack-smoke.js');

/** Every scratch directory the smoke test has, or has not, left in the system temp directory. */
function scratchEntries() {
  return readdirSync(tmpdir())
    .filter((name) => name.startsWith('funky-secure-pack-'))
    .sort();
}

/**
 * What `npm pack --pack-destination <dir> --json` writes under npm 11: an array of one entry. Measured
 * against this repository with npm 11.15.0; the fields the smoke test does not read are kept because the
 * shape is the point of the test, and a trimmed one would pass a parser the real output fails.
 */
const PACKED = [
  {
    id: 'funky-secure@0.10.0',
    name: 'funky-secure',
    version: '0.10.0',
    size: 335570,
    unpackedSize: 728688,
    shasum: 'c885c824a78b056440e41e749a13a09048d06066',
    integrity: 'sha512-8H2tX+tW1ve8pcYHwaHsVkxI21ve9vELA45qv4YjDfCxiqpKpL5bjdndhl9AWUMJ7FZWSIPiIBuBcpNnRTO44A==',
    filename: 'funky-secure-0.10.0.tgz',
    files: [{ path: 'package.json', size: 1419, mode: 420 }],
    entryCount: 1,
    bundled: [],
  },
];

test('a failed check removes its scratch directory instead of exiting past the finally', () => {
  // `process.exit` does not unwind, so a `fail()` that exits skips the `finally` that removes the
  // scratch tree and leaves it behind on the one run nobody repeats (#653). The failure travels as an
  // error now: the `finally` runs, and the entry point still answers with a status and one line.
  const before = scratchEntries();
  assert.throws(
    () => main({ run: () => { throw new Error('npm pack said no'); } }),
    /npm pack said no/,
    'the failure reaches the caller as an error, which is what lets the finally run',
  );
  assert.deepEqual(scratchEntries(), before, 'no funky-secure-pack-* directory outlives the failure');
});

/**
 * Run `body` with `npm_config_dry_run` set to `value`, and restore the environment exactly afterwards,
 * including the case where the variable was absent: a leftover `npm_config_dry_run` would make every
 * later test believe it runs under a dry run.
 * @param {string} value
 * @param {() => void} body
 */
function withDryRun(value, body) {
  const key = 'npm_config_dry_run';
  const had = Object.hasOwn(process.env, key);
  const before = process.env[key];
  process.env[key] = value;
  try {
    body();
  } finally {
    if (had) process.env[key] = before;
    else delete process.env[key];
  }
  assert.equal(Object.hasOwn(process.env, key), had, 'the variable exists after the test iff it existed before');
  assert.equal(process.env[key], before, 'the variable carries the value it carried before the test');
}

/**
 * The measured defect (S3): with `npm_config_dry_run=true` inherited, `npm pack --json` exits 0, reports
 * a `filename` and writes no file; `npm install <tgz>` exits 0 printing `added 1 package` and writes no
 * `node_modules`; the installed binary is then missing and this gate threw a module error three steps
 * later, which reads as a broken artifact instead of an unsupported rehearsal. The guard answers before
 * the seam is reached, so the test proves both halves: the message names the dry run, and npm was never
 * asked. Windows exports the variable in the case the caller wrote, so the name is matched without case.
 */
test('refuses to run under a dry run, before npm is reached', () => {
  withDryRun('true', () => {
    assert.throws(
      () => main({ run: () => { throw new Error('npm was reached'); } }),
      (error) =>
        /dry run/.test(error.message) &&
        !/npm was reached/.test(error.message) &&
        !error.message.includes('\n'),
      'a dry run must be refused with one line, before the nested pack is attempted',
    );
  });
});

/**
 * npm reads a value out of the environment its own way: measured on npm 12.2.3, `npm pack` writes no
 * tarball under `1`, `yes`, `on`, `0`, `no`, `off`, `FALSE` and a lone space as well as under `true`.
 * A guard that compares the value with `true` is bypassed by every other spelling above, and the raw
 * module error it exists to replace comes back with them.
 */
test('refuses every spelling of a dry run npm reads as true', () => {
  for (const spelling of ['1', 'yes', 'on', '0', 'no', 'off', 'FALSE', ' ']) {
    withDryRun(spelling, () => {
      assert.throws(
        () => main({ run: () => { throw new Error('npm was reached'); } }),
        (error) =>
          /dry run/.test(error.message) &&
          !/npm was reached/.test(error.message) &&
          !error.message.includes('\n'),
        `npm reads "${spelling}" as true, so the guard must refuse it as it refuses true`,
      );
    });
  }
});

/**
 * The other half of the same measurement: an empty value is unset to npm and the word `false` is false,
 * so under either a rehearsal can pass and the guard falls through to the gate. The seam throws
 * `npm was reached` to prove the check ran instead of refusing.
 */
test('falls through to the gate on the values npm reads as false', () => {
  for (const spelling of ['', 'false']) {
    withDryRun(spelling, () => {
      assert.throws(
        () => main({ run: () => { throw new Error('npm was reached'); } }),
        /npm was reached/,
        `npm reads "${spelling}" as false, so the gate must run instead of refusing`,
      );
    });
  }
});

test('reads the tarball name from the JSON array npm writes', () => {
  assert.equal(packedFilename(JSON.stringify(PACKED, null, 2)), 'funky-secure-0.10.0.tgz');
  assert.equal(packedFilename(JSON.stringify(PACKED)), 'funky-secure-0.10.0.tgz');
});

test('reads the tarball name from the object npm 12 writes, keyed by package name', () => {
  // Measured with npm 12.2.3: the same command that answers with the array above answers with a map.
  const byName = { 'funky-secure': PACKED[0] };
  assert.equal(packedFilename(JSON.stringify(byName, null, 2)), 'funky-secure-0.10.0.tgz');
  assert.equal(packedFilename(JSON.stringify(byName)), 'funky-secure-0.10.0.tgz');
  assert.throws(
    () => packedFilename(JSON.stringify({ 'funky-secure': { name: 'funky-secure', version: '0.10.0' } })),
    (error) => /^npm pack /.test(error.message) && !error.message.includes('\n'),
    'an entry without a filename is named as the problem, not handed on',
  );
});

test('names the problem instead of handing a downstream join a filename it does not have', () => {
  for (const stdout of [
    JSON.stringify([]),
    JSON.stringify([{ name: 'funky-secure', version: '0.10.0' }]),
    JSON.stringify({ filename: 'funky-secure-0.10.0.tgz' }),
  ]) {
    assert.throws(
      () => packedFilename(stdout),
      (error) => /^npm pack /.test(error.message) && !error.message.includes('\n'),
      `expected a one-line npm pack error for ${stdout}`,
    );
  }
});

/**
 * The measured defect: with `TEMP` and `TMP` pointing at `...\Temp\space test dir`, the gate exited 1 at
 * its pack call with `npm error path M:\funky-secure-v2\dir\funky-secure-pack-hHKyXh\package.json`,
 * because the joined command line split at the space and npm resolved the tail against `cwd`.
 *
 * The seam is `npmRun`'s injected `spawn`: every npm call already went through that one function, and it
 * is the last boundary before a child process exists, so a fake spawn shows exactly the argv npm would
 * receive without starting npm and without the network.
 */
test('runs npm without a shell, so a scratch path with a space in it stays one argument', () => {
  const spaced = join(tmpdir(), 'space test dir', 'funky-secure-pack-hHKyXh');
  const tarball = join(spaced, 'funky-secure-0.10.0.tgz');
  const consumer = join(spaced, 'consumer');
  const cli = join('C:', 'nodejs', 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const calls = [];
  const spawn = (file, argv, options) => {
    calls.push({ file, argv, options });
    return JSON.stringify(PACKED);
  };

  const packed = packSmoke.packedFilename(
    packSmoke.npmRun(['pack', '--pack-destination', spaced, '--json'], ROOT, { spawn, cli }),
  );
  packSmoke.npmRun(
    ['install', tarball, '--no-audit', '--no-fund', '--ignore-scripts', '--loglevel', 'error'],
    consumer,
    { spawn, cli },
  );

  assert.equal(packed, 'funky-secure-0.10.0.tgz');
  assert.equal(calls.length, 2, 'the smoke test still packs once and installs once');
  assert.deepEqual(
    calls[0].argv,
    [cli, 'pack', '--pack-destination', spaced, '--json'],
    'the spaced scratch path must reach npm as one argument, not as tokens a shell would split',
  );
  assert.deepEqual(
    calls[1].argv,
    [cli, 'install', tarball, '--no-audit', '--no-fund', '--ignore-scripts', '--loglevel', 'error'],
    'the tarball path is one argument for the install too',
  );
  for (const call of calls) {
    assert.equal(call.file, process.execPath, 'npm is run by this interpreter, so no shell is involved');
    assert.equal(call.options.shell, undefined, 'a shell would split a path that carries a space');
  }
  assert.equal(calls[1].options.cwd, consumer, 'the install still runs in the consumer directory');
});

test('asks npm for JSON, so the invoking npm config cannot change the output shape', () => {
  const line = readFileSync(PACK_SMOKE, 'utf8')
    .split('\n')
    .filter((text) => !/^\s*(\*|\/\/|\/\*)/.test(text))
    .find((text) => text.includes("'pack'"));

  assert.ok(line, 'scripts/pack-smoke.js must call npm pack');
  assert.match(line, /'--json'/, 'the npm pack invocation must pass --json');
  assert.match(line, /'--pack-destination'/, 'the tarball still lands in the scratch directory, not the repository');
});
