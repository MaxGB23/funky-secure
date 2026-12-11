#!/usr/bin/env node
/**
 * The package smoke test: pack what would be published, install it the way a user does, and run it.
 *
 * `files` in package.json decides what survives packing, and every mistake there fails at the same
 * place: the package installs and does not start. Nothing in the suite can see that, because the suite
 * runs from the repository, where every path exists. So the check packs the tarball, installs it into
 * a directory that contains nothing else, and asks the installed binary for its version and a report.
 *
 * It runs from `prepublishOnly`, and by hand as `node scripts/pack-smoke.js`. It uses no network: the
 * package has no dependencies, so the install only links the tarball's own files. It refuses to run under
 * `--dry-run`, because a dry-run pack writes no tarball and a dry-run install writes no `node_modules`:
 * nothing this check looks for could exist, and the missing binary reads as a broken artifact.
 *
 * The tarball name is read from `npm pack --json`, never from its human output: a lifecycle script
 * inherits the npm configuration of the command that invoked it, so the output shape is not this
 * script's to assume.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { npmCli } from './pack-guard.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A check that answered `no`: its message is the report, never a stack. */
class SmokeFailure extends Error {}

/**
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  // Thrown, never exited: `process.exit` does not unwind, so exiting here skipped the `finally` that
  // removes the scratch tree and left it behind on the one run nobody repeats (#653). The entry point
  // below turns this into the same one line and status the gate always answered with.
  throw new SmokeFailure(message);
}

/**
 * One npm run, without a shell: this interpreter, npm's own CLI entry point, then every argument as its
 * own element.
 *
 * The tokens used to be joined into a single `execSync` line, and that only looked correct while no
 * argument carried a space: with `TEMP` inside `...\Temp\space test dir` the line split there, the tail
 * became a positional npm resolved against `cwd`, and the gate exited 1 asking for
 * `<repo>\dir\funky-secure-pack-hHKyXh\package.json`. Arguments stay arguments here.
 * @param {string[]} args
 * @param {string} cwd
 * @param {{ spawn?: Function, cli?: string }} [deps] `spawn` is the seam the test drives: the child
 *   boundary, where the argv is final and no process needs to exist.
 * @returns {string}
 */
export function npmRun(args, cwd, { spawn = execFileSync, cli = npmCli() } = {}) {
  return spawn(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * The tarball name `npm pack --json` reports. The smoke test packs exactly one package, so the first
 * entry is the tarball. Asking for the name instead of reading it off the end of the human output is
 * what keeps the gate independent of the ambient npm config: with `npm_config_json=true` the human
 * output is JSON, and its last line is `]`.
 *
 * The shape of that JSON is npm's to change: npm 11 answered with an array of entries and npm 12 answers
 * with an object keyed by package name. Both are the packed set, so both are read; anything else is named.
 * @param {string} stdout the stdout of `npm pack --pack-destination <dir> --json`
 * @returns {string}
 */
export function packedFilename(stdout) {
  let packed;
  try {
    packed = JSON.parse(stdout);
  } catch {
    throw new Error(`npm pack did not answer with JSON: ${String(stdout).trim().split('\n')[0] || 'no output'}`);
  }
  const entries = packedEntries(packed);
  if (entries.length === 0) throw new Error('npm pack answered with no packed entry: nothing was packed');

  const filename = entries[0]?.filename;
  if (typeof filename !== 'string' || filename === '') {
    throw new Error('npm pack answered with a packed entry that carries no filename');
  }
  return filename;
}

/**
 * The entries of the packed set, whichever shape npm answered with: an array (npm 11), or a map from
 * package name to entry (npm 12). A lone entry is not accepted: without the array or the key it is
 * indistinguishable from a field of one, and the caller would join a path that does not exist.
 * @param {unknown} packed
 * @returns {unknown[]}
 */
function packedEntries(packed) {
  if (Array.isArray(packed)) return packed;
  const isMap =
    packed !== null &&
    typeof packed === 'object' &&
    Object.values(packed).every((entry) => entry !== null && typeof entry === 'object' && !Array.isArray(entry));
  if (!isMap) {
    throw new Error('npm pack answered with JSON that is neither an array of packed entries nor a map of them by name');
  }
  return Object.values(packed);
}

/**
 * The npm variable a dry run exports into every call this script makes (§S3, measured on npm 12.2.3).
 * Windows exports it in the case the caller wrote, so the name is matched without case.
 */
const DRY_RUN = 'npm_config_dry_run';

/**
 * Answer before anything is read or written when the environment cannot pass this gate by construction.
 *
 * Under `npm_config_dry_run=true`, which the nested npm calls inherit, `npm pack --json` exits 0, reports
 * a `filename` and writes no file, and `npm install <tgz>` exits 0 printing `added 1 package` and writes
 * no `node_modules`. The installed binary is then missing and this script throws a module error three
 * steps later, which reads as a broken artifact instead of an unsupported rehearsal — the class I-67
 * records for `npm_config_json`. The rehearsal is not this gate's to fix, so it is named and refused.
 *
 * The value is judged the way npm judges it, not by comparing it with `true`: measured on npm 12.2.3,
 * `npm pack` writes no tarball under `true`, `1`, `yes`, `on`, `0`, `no`, `off`, `FALSE` and a lone
 * space, and writes one under `false` and an empty value. A guard that named `true` alone was bypassed
 * by every other spelling npm accepts, which is the raw module error coming back.
 */
function refuseDryRun() {
  const name = Object.keys(process.env).find((each) => each.toLowerCase() === DRY_RUN);
  if (name === undefined) return;

  const value = String(process.env[name] ?? '');
  // npm treats an empty value as unset and the word `false` as false; it trims that word before
  // reading it, and it does read a value that is only whitespace as true.
  if (value === '' || value.trim() === 'false') return;

  fail(
    'a dry run cannot pass this gate: npm_config_dry_run is inherited by the nested calls, where `npm pack` writes no tarball and `npm install` writes no node_modules; run it without --dry-run, or stage a throwaway from a spent tag and reject it once a real version is published',
  );
}

/**
 * @param {{ run?: (args: string[], cwd: string) => string }} [deps] `run` is the seam the test drives:
 *   a check that fails before npm is ever reached, which is the path that used to leak the scratch tree.
 */
export function main({ run = npmRun } = {}) {
  refuseDryRun();
  const { version } = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
  const scratch = mkdtempSync(join(tmpdir(), 'funky-secure-pack-'));
  try {
    let packed;
    try {
      packed = packedFilename(run(['pack', '--pack-destination', scratch, '--json'], repo));
    } catch (error) {
      fail(error.message);
    }
    const tarball = join(scratch, packed);

    const consumer = join(scratch, 'consumer');
    mkdirSync(consumer);
    writeFileSync(join(consumer, 'package.json'), '{ "name": "consumer", "version": "1.0.0", "private": true }\n');
    run(['install', tarball, '--no-audit', '--no-fund', '--ignore-scripts', '--loglevel', 'error'], consumer);

    const binary = join(consumer, 'node_modules', 'funky-secure', 'bin', 'funky-secure.js');
    const reported = execFileSync(process.execPath, [binary, '--version'], { encoding: 'utf8' }).trim();
    if (reported !== version) fail(`the installed binary reports "${reported}", package.json says "${version}"`);

    // A directory the package never wrote: the scan has to answer from the tarball alone.
    writeFileSync(join(consumer, 'package.json'), '{ "name": "consumer", "version": "1.0.0" }\n');
    let stdout = '';
    let status = 0;
    try {
      stdout = execFileSync(process.execPath, [binary, 'scan', '--scope', 'repo', '--format', 'json'], {
        cwd: consumer,
        encoding: 'utf8',
      });
    } catch (error) {
      status = error.status ?? 1;
      stdout = String(error.stdout ?? '');
    }
    if (status !== 0 && status !== 1) fail(`the installed scan exited ${status}, which is neither a pass nor a violation`);

    const report = JSON.parse(stdout);
    if (report.tool.version !== version) fail(`the report carries version "${report.tool.version}"`);

    process.stdout.write(`✓ ${packed}: ${version} installs and reports ${report.summary.verdict}\n`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    // A check that failed is one line and a status; anything else is a defect and keeps its stack.
    if (!(error instanceof SmokeFailure)) throw error;
    process.stderr.write(`✖ ${error.message}\n`);
    process.exitCode = 1;
  }
}
