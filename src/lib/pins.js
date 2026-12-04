/**
 * `funky-secure pin` (RFC 11.9): the exact-versions findings, turned into one write per manifest.
 *
 * The report says which specifiers float; the lockfile says what they resolved to. A pin writes the
 * version the lockfile already recorded — never a guessed one — so the change moves no package and
 * only removes the freedom to move later (RFC 4.9).
 *
 * Three shapes are deliberate:
 * - **One plan item per file.** `applyPlan` writes each item's whole content, so two items for one
 *   `package.json` would leave only the last one's edit behind.
 * - **Every importer the lockfile records.** A monorepo's ranges live in its members, and a command
 *   whose whole purpose is to make ranges exact that left every member floating would have done a third
 *   of its job (RFC 0045). The manifest paths come from `pnpm-lock.yaml`'s importer keys — the same fact
 *   `start`'s pin step reads (I-92), not the workspace's members, which differ in both directions — and
 *   each one is a separate write, so a manifest the guard refuses never becomes a byte.
 * - **`--root-only` is the declared limit as a flag.** A repository that wants the old scope on purpose
 *   gets the root manifest alone, and the plan still names the importers it did not write.
 */

import { readFile } from 'node:fs/promises';

import { planTarget } from './writers.js';
import { parseLockfile, recordedVersion } from './lockfile.js';
import { validateWriteTarget } from './paths.js';
import { DEPENDENCY_SECTIONS, isCatalogue, isFloating } from './specifiers.js';

const PACKAGE_JSON = 'package.json';
/** The importer `pnpm-lock.yaml` uses for the repository root. */
const ROOT_IMPORTER = '.';

/** @param {string} text */
function detectIndent(text) {
  const match = text.match(/\n([ \t]+)"/);
  return match === null ? 2 : match[1];
}

/**
 * The manifest one lockfile importer declares its ranges in, repository-relative.
 * @param {string} importer a key of `pnpm-lock.yaml`'s `importers` map
 * @returns {string}
 */
export function importerManifest(importer) {
  return importer === ROOT_IMPORTER ? PACKAGE_JSON : `${importer}/${PACKAGE_JSON}`;
}

/**
 * Every pin one manifest needs, from the importer the lockfile records for it.
 *
 * @param {{ manifestText?: string | null, lock?: object | null, relative?: string }} options
 * @returns {{ pins: Array<{ section: string, name: string, from: string, to: string }>, exact: string[], catalogue: string[], unrecorded: string[], reason: string | null }}
 */
function collectManifestPins({ manifestText = null, lock = null, relative = PACKAGE_JSON }) {
  const empty = { pins: [], exact: [], catalogue: [], unrecorded: [], reason: null };
  if (typeof manifestText !== 'string') {
    return { ...empty, reason: `${relative} could not be read` };
  }
  let manifest;
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    return { ...empty, reason: `${relative} is not valid JSON` };
  }
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { ...empty, reason: `${relative} does not contain a JSON object` };
  }

  const pins = [];
  const exact = [];
  const catalogue = [];
  const unrecorded = [];
  for (const section of DEPENDENCY_SECTIONS) {
    const dependencies = manifest[section];
    if (dependencies === null || typeof dependencies !== 'object' || Array.isArray(dependencies)) {
      continue;
    }
    for (const [name, specifier] of Object.entries(dependencies)) {
      if (isCatalogue(specifier)) {
        // Neither floating nor exact: the version is the catalogue's. Counted separately so the plan
        // can say it was left alone instead of calling it exact, which would be a different claim (0026).
        catalogue.push(`${name} (${section})`);
        continue;
      }
      if (!isFloating(specifier)) {
        // Counted, not ignored: a second run that writes nothing must still say the manifest is at
        // policy, or its summary claims zero of both and reads as if nothing had been checked (0013).
        if (typeof specifier === 'string') exact.push(`${name} (${section})`);
        continue;
      }
      const version = recordedVersion(lock, name, section);
      if (typeof version !== 'string' || version === '') {
        unrecorded.push(`${name} (${section})`);
        continue;
      }
      pins.push({ section, name, from: specifier, to: version });
    }
  }

  return { pins, exact, catalogue, unrecorded, reason: null };
}

/**
 * Every pin one manifest needs, from the lockfile's own record.
 *
 * `importer` is the lockfile key the manifest is written for: `.` for the root, a member's directory
 * otherwise. A manifest whose importer the lockfile does not record reads no version at all, which is
 * what makes the root-only reading of a member report it as unpinnable instead of pinning it to
 * something the other importer happens to share.
 *
 * @param {{ packageJsonText?: string | null, lockfileText?: string | null, importer?: string }} options
 * @returns {{ pins: Array<{ section: string, name: string, from: string, to: string }>, exact: string[], catalogue: string[], unrecorded: string[], reason: string | null }}
 */
export function collectPins({
  packageJsonText = null,
  lockfileText = null,
  importer = ROOT_IMPORTER,
} = {}) {
  const parsed = typeof lockfileText === 'string' ? parseLockfile(lockfileText) : null;
  const lock = parsed?.supported === true ? parsed.importers?.[importer] ?? null : null;
  return collectManifestPins({
    manifestText: packageJsonText,
    lock,
    relative: importerManifest(importer),
  });
}

/**
 * Adds the pins to one manifest, keeping its indentation and its line endings.
 *
 * A specifier that is not a plain string is left alone: `pin` rewrites the manifests it understands and
 * reports the rest, which is also why a conflict never reaches `applyPlan`.
 *
 * @param {string} text
 * @param {Array<{ section: string, name: string, to: string }>} pins
 * @param {string} [relative] the manifest's name, for the reason a write cannot be built
 * @returns {{ ok: true, content: string } | { ok: false, reason: string }}
 */
export function applyPins(text, pins, relative = PACKAGE_JSON) {
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    return { ok: false, reason: `${relative} is not valid JSON` };
  }

  for (const pin of pins) {
    const section = manifest?.[pin.section];
    if (section === null || typeof section !== 'object') {
      return { ok: false, reason: `${pin.section} disappeared while writing` };
    }
    section[pin.name] = pin.to;
  }

  const indent = detectIndent(text);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let content = JSON.stringify(manifest, null, indent);
  if (eol === '\r\n') content = content.replace(/\n/g, '\r\n');
  if (text.endsWith('\n') || text.endsWith('\r')) content += eol;
  return { ok: true, content };
}

/**
 * The bytes of one importer's manifest, and the three states a manifest can be in.
 *
 * The root manifest is the one the scan already collected, so nothing is read here. A member is the
 * manifest of a directory `pnpm-lock.yaml` names: the collector already read it when the workspace's own
 * globs reach that directory, and one the globs do not reach — `cli/template/base` in create-t3-app is
 * the measured case — is read through the same write-target guard that decides where the write may land,
 * so a lockfile key that leaves the repository is neither read nor written.
 *
 * `absent` is a member with no manifest: it declares no range, so there is nothing to pin and nothing to
 * report. `refused` is a target the guard will not write, which the plan reports as a conflict.
 *
 * @param {{ ctx: object, collector: object | undefined, importer: string }} options
 * @returns {Promise<{ relative: string, text: string | null, absent: boolean, refused: string | null }>}
 */
async function readManifest({ ctx, collector, importer }) {
  const relative = importerManifest(importer);
  if (importer === ROOT_IMPORTER) {
    const file = ctx?.repo?.files?.packageJson ?? null;
    return { relative, text: file?.text ?? null, absent: file === null, refused: null };
  }

  const collected = Array.isArray(ctx?.repo?.importers) ? ctx.repo.importers : [];
  const known = collected.find((entry) => entry?.dir === importer);
  if (known !== undefined) {
    return { relative, text: typeof known.text === 'string' ? known.text : null, absent: false, refused: null };
  }

  const guard = validateWriteTarget({
    root: ctx?.repo?.root,
    relative,
    expectedBasename: PACKAGE_JSON,
  });
  if (guard.ok !== true) return { relative, text: null, absent: false, refused: guard.reason };
  if (typeof collector?.read !== 'function') return { relative, text: null, absent: false, refused: null };

  const read = await collector.read(guard.path);
  if (read.ok === true) return { relative, text: read.value, absent: false, refused: null };
  // Absent and unreadable are different answers: one is a manifest that declares nothing, the other a
  // file this command cannot see, which the plan reports instead of passing over in silence.
  return { relative, text: null, absent: read.error?.code === 'ENOENT', refused: null };
}

/**
 * The manifests `pin` will write, and the ones the resolve before it can make it write.
 *
 * `start` prints two steps from this one fact — the note that names the importers the pin step writes,
 * and the commit that stages them — so the route cannot promise a file the command does not write, nor
 * leave one it does write out of the commit, and never one that carries nothing to write: those `pin`
 * reports and leaves (review R2-001, R3-001, R4-001, R4-002). It reads manifests and writes nothing.
 *
 * @param {{ ctx: object, collector?: object }} options
 * @returns {Promise<{ manifests: string[], importers: string[] }>}
 */
export async function pinManifestPaths({ ctx, collector }) {
  const lockfileText = ctx?.repo?.files?.lockfile?.text ?? null;
  const parsed = typeof lockfileText === 'string' ? parseLockfile(lockfileText) : null;
  const recorded = Object.keys(parsed?.importers ?? {});
  // A member the lockfile has not recorded is still one `pin` writes: step 7's resolve records it (R4-001).
  const declared = (Array.isArray(ctx?.repo?.importers) ? ctx.repo.importers : [])
    .map((entry) => entry?.dir)
    .filter((dir) => typeof dir === 'string' && dir !== '' && dir !== ROOT_IMPORTER);
  const planned = [ROOT_IMPORTER, ...recorded.filter((key) => key !== ROOT_IMPORTER)];
  // Root, then the lockfile's order, then the declared members: the plan's order, so two runs agree.
  for (const dir of declared) if (!planned.includes(dir)) planned.push(dir);

  const manifests = [];
  const importers = [];
  for (const importer of planned) {
    const manifest = await readManifest({ ctx, collector, importer });
    // A manifest this run cannot read is one `pin` reports and does not write, and one whose path
    // `git add` would refuse for not being there: absent and unreadable both leave the set.
    if (manifest.refused !== null || manifest.text === null) continue;
    const lock = parsed?.supported === true ? parsed.importers?.[importer] ?? null : null;
    const found = collectManifestPins({ manifestText: manifest.text, lock, relative: manifest.relative });
    // A manifest `pin` cannot parse is a reason it prints and a write it never builds.
    if (found.reason !== null) continue;
    // The write the plan can see: a pin to set. An all-exact and a catalogue-only manifest have none.
    const writes = found.pins.length > 0;
    // The write it cannot see yet: a declared member the resolve above records, counted apart from
    // catalogue references so one never makes a member pinnable (0026).
    const pending = !recorded.includes(importer) && found.unrecorded.length > 0;
    if (!writes && !pending) continue;
    manifests.push(manifest.relative);
    if (importer !== ROOT_IMPORTER) importers.push(importer);
  }
  return { manifests, importers };
}

/**
 * The plan `pin` prints and `--apply` performs, one item per manifest it writes.
 *
 * @param {{ ctx: object, collector?: object, rootOnly?: boolean }} options
 * @returns {Promise<{ items: Array<object>, notes: string[], pins: Array<object> }>}
 */
export async function planPins({ ctx, collector, rootOnly = false }) {
  const lockfileText = ctx?.repo?.files?.lockfile?.text ?? null;
  const parsed = typeof lockfileText === 'string' ? parseLockfile(lockfileText) : null;
  // The scope is the lockfile's own importer keys. The derivation is unconditional because the parser is
  // what decides: it returns no `importers` at all for a shape it does not support (`supported: false`,
  // reason `unsupported-lockfile-shape`), so there is nothing here for a predicate to filter. Review
  // R3-001 read the old gate as dropping importers an unsupported file still carried; the measurement
  // says it carries none, and the baseline derived the same empty list.
  const recorded = Object.keys(parsed?.importers ?? {});
  const beyondRoot = recorded.filter((key) => key !== ROOT_IMPORTER);
  // The lockfile's importer keys are the scope, and the root is always in it: a lockfile that records no
  // importer but the root — or none at all — plans `package.json` exactly as before (11.7 step 8's
  // condition, read here from the same fact).
  const planned = rootOnly ? [ROOT_IMPORTER] : [ROOT_IMPORTER, ...beyondRoot];

  const items = [];
  const pins = [];
  const unrecorded = [];
  const manifestReasons = [];
  let catalogue = 0;

  for (const importer of planned) {
    const manifest = await readManifest({ ctx, collector, importer });
    // An importer the guard refuses is named as a conflict and never read: the write may not land there,
    // so there is no version to look up and no bytes to build.
    if (manifest.refused !== null) {
      items.push(
        planTarget(ctx, {
          relative: manifest.relative,
          operation: 'set exact versions',
          result: { ok: false, state: 'conflict', reason: manifest.refused, key: null },
        }),
      );
      continue;
    }
    // A member whose manifest is not on disk declares no range: nothing to pin, and nothing to report.
    if (manifest.absent && importer !== ROOT_IMPORTER) continue;

    const lock = parsed?.supported === true ? parsed.importers?.[importer] ?? null : null;
    const found = collectManifestPins({
      manifestText: manifest.text,
      lock,
      relative: manifest.relative,
    });

    if (found.reason !== null) {
      // The root is the boundary the single-manifest path always had: it returned no items on any
      // reason, and a loop that keeps going writes a member while the manifest the run was asked about
      // is unreadable. That partial write is the one thing widening the scope must not add (review
      // R2-001, R3-002).
      if (importer === ROOT_IMPORTER) return { items: [], notes: [found.reason], pins: [] };
      manifestReasons.push(found.reason);
      continue;
    }

    // A member's sentences name their own file, because there is more than one manifest in the plan; the
    // root's keep the bytes they always printed.
    const where = manifest.relative === PACKAGE_JSON ? '' : `${manifest.relative}: `;
    for (const missing of found.unrecorded) unrecorded.push(`${where}${missing}`);
    catalogue += found.catalogue.length;

    if (found.pins.length > 0) {
      const written = applyPins(manifest.text, found.pins, manifest.relative);
      const result = written.ok
        ? {
            ok: true,
            operation: 'set exact versions',
            content: written.content,
            state: 'would-write',
            reason: `pins ${found.pins.length} specifier${found.pins.length === 1 ? '' : 's'} to the version pnpm-lock.yaml records`,
          }
        : { ok: false, state: 'conflict', reason: written.reason, key: null };
      items.push(
        planTarget(ctx, {
          relative: manifest.relative,
          operation: 'set exact versions',
          result,
        }),
      );
      for (const pin of found.pins) pins.push({ ...pin, relative: manifest.relative });
      continue;
    }

    // Nothing to write is a plan too. An item with `would-skip` is how the renderer says "this file is
    // already at policy", which is the truth here and what the old summary contradicted (0013).
    if (found.exact.length === 0) continue;
    const count = found.exact.length;
    items.push(
      planTarget(ctx, {
        relative: manifest.relative,
        operation: 'keep exact versions',
        result: {
          ok: true,
          state: 'would-skip',
          reason: `${count} specifier${count === 1 ? ' is' : 's are'} already exact`,
        },
      }),
    );
  }

  const notes = [...manifestReasons];
  for (const missing of unrecorded) {
    notes.push(`${missing} floats and the lockfile records no version, so it is not pinned`);
  }
  if (catalogue > 0) {
    notes.push(
      `${catalogue} catalogue reference${catalogue === 1 ? '' : 's'} left alone: the version lives in ` +
        'pnpm-workspace.yaml, and pinning one here would delete the reference',
    );
  }
  // The declared limit, printed only where the flag asked for it: at the default scope those importers
  // are written, so naming them as unpinned would be the false sentence RFC 0045 removes.
  if (rootOnly && beyondRoot.length > 0) {
    const count = beyondRoot.length;
    notes.push(
      `${count} lockfile importer${count === 1 ? '' : 's'} not pinned (${beyondRoot.join(', ')}): pin writes the root importer only`,
    );
  }

  return { items, notes, pins };
}
