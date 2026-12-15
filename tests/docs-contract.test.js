/**
 * The documentation contract (RFC 0024, I-55).
 *
 * The suite passes because the code is correct; nothing in it compared the documents with the code,
 * so a release could change a printed step and leave five pages describing the previous one. Each
 * test below is one fact the code owns and a document restates, read from the real sources — `COMMANDS`,
 * `FLAGS`, the catalog, `package.json` — so a failure names the page that drifted instead of a line in
 * a rule module.
 *
 * Everything here is deterministic, writes nothing, and spawns one program and only one: `git`. The home-path gate
 * asks it for the tracked set and, in a second read-only call, for which of those files are binary. That set is the
 * input under test rather than ambient state, nothing here reaches the network or the clock, and both commands are
 * entries in the closed probe list of `src/lib/probes.js`. Nothing else in this file spawns a process.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COMMANDS, FLAGS, renderHelp } from '../src/cli.js';
import { HOME, PLACEHOLDERS, scanLine, scanText } from '../scripts/home-path.js';
import { trackedFiles } from '../src/lib/git.js';
import { createCollector } from '../src/lib/probes.js';
import { catalog } from '../src/rules/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * @param {string[]} segments
 * @returns {string} the file's text
 */
function read(...segments) {
  return readFileSync(join(ROOT, ...segments), 'utf8');
}

/**
 * Every markdown page under a directory, recursively.
 * @param {string} directory
 * @returns {string[]} absolute paths
 */
function markdownUnder(directory) {
  const found = [];

  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) found.push(...markdownUnder(path));
    else if (name.endsWith('.md')) found.push(path);
  }

  return found;
}

/**
 * The documents this contract covers: the normative spec and the pages a user reads, plus the two
 * root pages and the shipped skill — every page a claim about the command surface can live in.
 * @returns {string[]} absolute paths
 */
function shippedDocuments() {
  return [
    ...markdownUnder(join(ROOT, 'docs')),
    ...markdownUnder(join(ROOT, 'skills')),
    join(ROOT, 'README.md'),
    join(ROOT, 'CONTRIBUTING.md'),
    join(ROOT, 'AGENTS.md'),
  ];
}

/**
 * Splits prose into sentence-sized pieces. Lines are boundaries too, so a table row is one piece and a
 * wrapped paragraph is read one line at a time: a check that is slightly too strict is cheaper to fix
 * than one that misses a sentence because two lines happened to be in the way.
 * @param {string} text
 * @returns {string[]}
 */
function pieces(text) {
  return text.split(/(?<=[.!?])\s+|\n/).filter((piece) => piece !== '');
}

/**
 * The rows of the `## Flags` table of `docs/cli.md`, as flag name -> the commands its "Accepted by"
 * cell names. The table is parsed instead of grepped on purpose: a flag named somewhere in the prose
 * is not a documented applicability, and the cell is the only place that states which commands accept
 * it.
 * @param {string} text
 * @returns {Map<string, string[]>}
 */
function flagTable(text) {
  const start = text.search(/^## Flags$/m);
  assert.notEqual(start, -1, 'docs/cli.md has no "## Flags" section');
  const after = text.slice(start + 1);
  const next = after.search(/^## /m);
  const section = next === -1 ? after : after.slice(0, next);

  const rows = new Map();
  for (const line of section.split('\n')) {
    const row = /^\| `(--[a-z-]+)` \| ([^|]+) \|/.exec(line);
    if (row === null) continue;
    const cell = row[2];
    const accepted = cell.includes('every command')
      ? COMMANDS.map((command) => command.name)
      : [...cell.matchAll(/`([a-z][a-z-]*)`/g)].map((match) => match[1]);
    rows.set(row[1], accepted);
  }

  return rows;
}

/// The command surface (RFC 11, 13.1). A command the parser dispatches but no page documents is a
/// command a reader cannot find.

test('every command the CLI dispatches has a section in docs/cli.md', () => {
  const text = read('docs', 'cli.md');

  for (const command of COMMANDS) {
    assert.match(
      text,
      new RegExp(`^### \`${command.name}\`$`, 'm'),
      `docs/cli.md has no "### \`${command.name}\`" section for the ${command.name} command`,
    );
  }
});

/// Flag applicability (RFC 11): the closed list is the contract, and the table is where a reader
/// learns that `start --preset` is a usage error rather than a silently ignored argument.

test('the docs/cli.md flag table states every command each flag accepts', () => {
  const table = flagTable(read('docs', 'cli.md'));

  for (const flag of FLAGS) {
    const accepted = table.get(flag.name);
    assert.ok(accepted !== undefined, `docs/cli.md has no table row for ${flag.name}`);

    for (const command of flag.commands) {
      assert.ok(
        accepted.includes(command),
        `docs/cli.md says ${flag.name} is not accepted by ${command}, and the CLI accepts it there`,
      );
    }

    // The other direction too: a row that claims a command the parser rejects costs the reader a run.
    for (const command of accepted) {
      assert.ok(
        flag.commands.includes(command),
        `docs/cli.md says ${flag.name} is accepted by ${command}, and the CLI rejects it there`,
      );
    }
  }
});

/// The README is the page a reader meets first, so its command list is the list of what exists.

test('the README command list names every command the CLI dispatches', () => {
  const text = read('README.md');
  const start = text.search(/^## .*The commands$/m);
  assert.notEqual(start, -1, 'README.md has no "## 🚦 The commands" section');
  const after = text.slice(start + 1);
  const next = after.search(/^## /m);
  const section = next === -1 ? after : after.slice(0, next);

  const listed = new Set(
    [...section.matchAll(/^\| `([a-z][a-z-]*)` \|/gm)].map((match) => match[1]),
  );
  assert.ok(listed.size > 0, 'the README command table lists no command');

  for (const command of COMMANDS) {
    assert.ok(
      listed.has(command.name),
      `the README command table has no row for the ${command.name} command`,
    );
  }
});

/// The four exit codes (RFC 10.4, 0008). This is the one class in the audit that was not stale but
/// wrong: a refusal is `3`, and a page that says `2` tells an integration to retry a decision.

test('the help names all four exit codes, and no summary understates a command that can refuse', () => {
  // The summary is the first line a reader sees. A command that can refuse must not announce a
  // three-code surface; `scan` only reads and never refuses, so 0/1/2 is the truth for it (0024). The
  // four codes are named once, in the block every command shares.
  const help = renderHelp({ catalog: [] });
  for (const code of ['0', '1', '2']) {
    assert.match(help, new RegExp(`[·:] ${code} `), `the help never names exit ${code}`);
  }
  assert.match(help, /exit code 3 means/, 'the fourth code is named');

  const writers = new Set(['init', 'pin', 'migrate', 'skill']);
  for (const command of COMMANDS) {
    if (!writers.has(command.name)) continue;
    assert.doesNotMatch(
      command.summary,
      /exits? 0, 1 or 2/i,
      `the ${command.name} summary claims no fourth exit code, but it can refuse`,
    );
  }
});

test('the three pages that explain the contract say a refusal is exit 3', () => {
  for (const page of [['docs', 'cli.md'], ['README.md'], ['docs', 'guide.md']]) {
    const text = read(...page);
    const says = pieces(text).some(
      (piece) => /refus/i.test(piece) && /(^|[^\d])3(?=[^\d]|$)/.test(piece),
    );
    assert.ok(says, `${page.join('/')} never says that a refusal is exit 3`);
  }
});

test('no document says a refusal is exit 2', () => {
  // The predicate is word-scoped on purpose. A sentence that names the exit code and the word
  // "refusal" is making one claim about the two, and the claim is what the code contradicts. The
  // true sentences this must not fail on are shaped differently — "a refusal is not a `2`", or
  // "`2` ... never used for a refusal" — so they never pair "exit 2" with the word in one sentence.
  const claim = /exit(?:s|ed)?[ `]*2(?![0-9])/;

  for (const path of shippedDocuments()) {
    const relative = path.slice(ROOT.length).replace(/\\/g, '/');

    for (const piece of pieces(readFileSync(path, 'utf8'))) {
      if (!/refusal/i.test(piece) || !claim.test(piece)) continue;
      assert.fail(`${relative} says a refusal exits 2: ${piece.trim()}`);
    }
  }
});

test('the exit-3 list of docs/cli.md names no case the code answers with exit 2', () => {
  // The list and the paragraph beside it describe one command, and the two codes are not
  // interchangeable: `3` is a situation the tool understood and refused, `2` is a question it could
  // not answer. Two guards read as refusals in prose and are a `ConfigError` in the code — a working
  // tree git cannot report (so the dirty check cannot be made), and a plan item that is stale or
  // empty. A page that files them under `3` sends a script down the refusal branch for a crash.
  const lines = read('docs', 'cli.md').split('\n');
  const start = lines.findIndex((line) => line.startsWith('It refuses — exit `3`'));
  assert.notEqual(start, -1, 'docs/cli.md carries no "It refuses — exit `3`" list');

  const bullets = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('- ')) bullets.push(line);
    else if (bullets.length > 0) break;
  }
  assert.ok(bullets.length > 0, 'the exit-3 refusal of docs/cli.md lists no case');

  const cases = [
    [/carries no content|content changed/i, 'a stale or empty plan item'],
    [/cannot report|could not report/i, 'a working tree git cannot report'],
  ];

  for (const [phrase, what] of cases) {
    const listed = bullets.find((bullet) => phrase.test(bullet));
    assert.ok(
      !listed,
      `docs/cli.md lists ${what} as an exit-3 refusal, and the code answers it with exit 2: ${listed}`,
    );
  }

  // Moving a case is not deleting it: both are still named on the page, as the exit-2 situations they
  // are. A bullet removed and forgotten would pass the checks above and lose the knowledge.
  for (const [phrase, what] of cases) {
    assert.match(
      lines.join('\n'),
      phrase,
      `docs/cli.md dropped ${what} instead of naming it as an exit-2 situation`,
    );
  }
});

/// The refusal list is the page a script's author reads to decide what a failure means. The contract
/// makes one case a refusal that the list never named: a plan that writes nothing and carries a conflict
/// exits `3` (0037, I-80), because exit `0` would report a success that did not happen. The page said the
/// opposite in prose and listed only the dirty target, so a reader concluded the case exits `0`.

test('the refusal list names the conflict-only plan the contract makes exit 3', () => {
  const lines = read('docs', 'cli.md').split('\n');
  const start = lines.findIndex((line) => line.startsWith('It refuses — exit `3`'));
  assert.notEqual(start, -1, 'docs/cli.md carries no "It refuses — exit `3`" list');

  const bullets = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('- ')) bullets.push(line);
    else if (bullets.length > 0) break;
  }

  // A bullet that merely says "conflict" is not this case: what makes it exit `3` is that the plan writes
  // nothing, so the qualifier is half the claim and it is asserted here rather than left to the prose.
  assert.ok(
    bullets.some(
      (bullet) => /conflict/i.test(bullet) && /no write|writes nothing/i.test(bullet),
    ),
    'docs/cli.md names no refusal for a plan that writes nothing and carries a conflict, and the contract makes it exit 3',
  );

  // The page is only right while the contract says it, so the rule is read from the spec rather than
  // restated here: a spec change that loosened it would otherwise leave the page confidently wrong.
  assert.match(
    read('docs', 'spec', 'commands.md'),
    /performs no write and carries at least one conflict exits `3`/,
    'docs/spec/commands.md no longer makes the conflict-only plan a refusal, so the page cannot cite it',
  );
});

/// The version strings (RFC 17.5). An install line with the wrong version is the first thing a new
/// user copies, and `docs/spec/report.md` was still showing a report from 0.4.0.

test('the published version appears where a reader copies it, and nowhere older', () => {
  const version = JSON.parse(read('package.json')).version;
  assert.match(version, /^\d+\.\d+\.\d+$/, 'package.json carries no semver version');

  for (const page of [['README.md'], ['docs', 'guide.md']]) {
    assert.ok(
      read(...page).includes(`funky-secure@${version}`),
      `${page.join('/')} carries no "funky-secure@${version}" install line`,
    );
  }

  // Two shapes are claims about this package: the install line (`funky-secure@1.2.3`) and the tool
  // block of a JSON document (`"version": "1.2.3"`). A page that narrates an older installed copy,
  // as the `skill --install` captures do, is not a claim about the shipped version.
  for (const path of shippedDocuments()) {
    const relative = path.slice(ROOT.length).replace(/\\/g, '/');
    const text = readFileSync(path, 'utf8');

    for (const match of text.matchAll(/funky-secure@(\d+\.\d+\.\d+)/g)) {
      assert.equal(match[1], version, `${relative} installs funky-secure@${match[1]}, not @${version}`);
    }
    // The decision log quotes other tools' manifests when it explains a defect — a `packageManager`
    // object carrying another version is the evidence for a fix, not a claim about this package. The
    // whole document is still checked for an install line, which cannot be anything but this package.
    if (relative === 'docs/decisions.md') continue;
    // `init` prints the writes it would make, and one of them sets `devEngines.packageManager` to a
    // descriptor naming pnpm and its version. That version is pnpm's - the line says so - and it is
    // the only shape here that is not a claim about this package.
    const lineAt = (at) => text.slice(text.lastIndexOf('\n', at) + 1, text.indexOf('\n', at) === -1 ? text.length : text.indexOf('\n', at));
    for (const match of text.matchAll(/"version":\s*"(\d+\.\d+\.\d+)"/g)) {
      if (/"name"\s*:\s*"pnpm"/.test(lineAt(match.index))) continue;
      assert.equal(match[1], version, `${relative} shows a tool version of ${match[1]}, not ${version}`);
    }
  }
});

/// The shipped skill restates the manifest's version in its frontmatter. The install tests compare a
/// copy against that same file, so a stale number there was validated by the test meant to catch it:
/// bump the manifest, forget this line, and the tarball ships a skill labelled with the old version
/// while the suite stays green.

test('the shipped skill declares the version the manifest owns', () => {
  const version = JSON.parse(read('package.json')).version;
  const declared = /^version:\s*(\S+)\s*$/m.exec(read('skills', 'funky-secure', 'SKILL.md'));

  assert.ok(declared, 'skills/funky-secure/SKILL.md carries no version in its frontmatter');
  assert.equal(
    declared[1],
    version,
    `skills/funky-secure/SKILL.md declares version ${declared[1]}, and the manifest says ${version}`,
  );
});

/// The catalogue (RFC 8.2, 0024). Three rules entered it without a section, and nothing compared the
/// two counts, so the spec went on saying nine while twelve ran.

test('the rule catalogue states a number of rules that matches the code, one section each', () => {
  const text = read('docs', 'spec', 'rules.md');
  const WORDS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  };

  const numbered = [...text.matchAll(/^#### R(\d+) — `([^`]+)`/gm)];
  assert.equal(
    numbered.length,
    catalog.length,
    `docs/spec/rules.md has ${numbered.length} "#### R" sections and the catalog has ${catalog.length} rules`,
  );

  // Numbering is append-only (0024): R5 means the fifth catalog rule in every citation in the
  // repository, so section n must document catalog[n - 1].
  numbered.forEach((match, index) => {
    assert.equal(Number(match[1]), index + 1, `docs/spec/rules.md numbers a section R${match[1]} at position ${index + 1}`);
    assert.equal(
      match[2],
      catalog[index].id,
      `docs/spec/rules.md calls R${match[1]} "${match[2]}" and the catalog has "${catalog[index].id}" there`,
    );
  });

  const stated = text.match(/^### 8\.2 The (\w+) rules$/m);
  assert.ok(stated, 'docs/spec/rules.md no longer states how many rules section 8.2 covers');
  const count = WORDS[stated[1].toLowerCase()];
  assert.equal(
    count,
    catalog.length,
    `docs/spec/rules.md says ${stated[1]} rules and the catalog has ${catalog.length}`,
  );

  for (const rule of catalog) {
    assert.ok(
      existsSync(join(ROOT, 'docs', 'rules', `${rule.id}.md`)),
      `docs/rules/${rule.id}.md is missing for the ${rule.id} rule`,
    );
  }
});

/// The path map (AGENTS.md). A map that names a page nobody has is worse than no map: it is the first
/// thing a new contributor opens.

test('every path in the AGENTS.md path map exists', () => {
  const text = read('AGENTS.md');
  const start = text.search(/^## Paths$/m);
  assert.notEqual(start, -1, 'AGENTS.md has no "## Paths" section');
  const after = text.slice(start + 1);
  const next = after.search(/^## /m);
  const section = next === -1 ? after : after.slice(0, next);

  const paths = [...section.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1]);
  assert.ok(paths.length > 0, 'the AGENTS.md path map lists no path');

  for (const listed of paths) {
    // A row may name a family of files — `docs/rules/<id>.md`, `odd/tasks/<feature>.md` — and a
    // placeholder is not a path. The literal prefix up to the first placeholder segment is what the
    // entry promises exists, so that is what is checked.
    const segments = listed.split('/');
    const firstPlaceholder = segments.findIndex((segment) => segment.includes('<'));
    const literal = (firstPlaceholder === -1 ? segments : segments.slice(0, firstPlaceholder))
      .filter((segment) => segment !== '')
      .join('/');

    assert.notEqual(literal, '', `the AGENTS.md path map entry \`${listed}\` names nothing literal`);
    assert.ok(
      existsSync(join(ROOT, literal)),
      `the AGENTS.md path map names \`${listed}\`, and ${literal} does not exist`,
    );
  }
});

/// The decision registry (`docs/decisions.md`). I-22 says the log is "the present", edited freely —
/// and nothing compared the log with itself, so the page arrived on `main` twice: 197 rows for 99
/// decisions, the first copy's I-98 cut mid-sentence with the page heading pasted into its row, and
/// only the second copy carrying I-99. A reader cites the number, so a number with two rows is two
/// answers to one question.

test('the decision registry states each decision once, in a row that is whole', () => {
  const text = read('docs', 'decisions.md');
  const rows = text.split('\n').filter((line) => /^\|\s*[DI]-\d+/.test(line));
  assert.ok(rows.length > 0, 'docs/decisions.md carries no I- or D- row');

  const seen = new Set();
  for (const row of rows) {
    const id = row.split('|')[1].trim();
    assert.match(id, /^[DI]-\d+$/, `a registry row carries no decision number: ${row.slice(0, 64)}`);
    // A whole table row closes its last cell. A row cut mid-sentence runs into whatever followed it
    // — which is how I-98 lost the rest of its sentence and its entire file cell.
    assert.ok(
      row.trimEnd().endsWith('|'),
      `the registry row ${id} is cut: it never closes its last cell`,
    );
    assert.ok(!seen.has(id), `the registry states ${id} twice`);
    seen.add(id);
  }
});

/**
 * The packed set has one source — `package.json`'s `files` — and §17.4 of `docs/delivery.md` restates
 * it for a reader of the release path. The restatement stopped at `docs/rules/` when `docs/learn/`
 * entered `files` (`653931f`) and shipped in two releases before anyone read the two side by side, which
 * is exactly the drift this file exists to catch. `package.json` and `LICENSE` are named in the
 * paragraph because npm packs them whatever `files` says.
 */
test('the packed set §17.4 enumerates is `files` plus what npm always packs', () => {
  const text = readFileSync(join(ROOT, 'docs', 'delivery.md'), 'utf8');
  const start = text.indexOf('The packed-file check compares');
  assert.notEqual(start, -1, 'docs/delivery.md §17.4 must restate the packed set');
  const paragraph = text.slice(start, text.indexOf('Any other entry', start));
  const looksLikePath = (token) => token === 'LICENSE' || token.endsWith('/') || /\.(md|json|jpg)$/.test(token);
  const named = [...paragraph.matchAll(/`([^`]+)`/g)]
    .map((match) => match[1])
    .filter(looksLikePath)
    .map((token) => token.replace(/^\.\//, ''));
  const declared = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    .files.map((entry) => entry.replace(/^\.\//, ''));

  assert.deepEqual(
    [...new Set(named)].sort(),
    [...new Set([...declared, 'LICENSE', 'package.json'])].sort(),
    'the packed set §17.4 enumerates is not the one `files` declares',
  );
});

/// The home-path gate (`S3` of `odd/tasks/home-path-hygiene.md`, `I-118`). A capture pastes whatever the shell
/// printed, and this repository's own captures carried the account name of the machine they were taken on into
/// nineteen lines of seven tracked files, six of which ship inside the packed tarball. The substitution is done;
/// this is the sentence that keeps the next capture out. It reads the tracked set, so an untracked scratch copy
/// cannot decide it, and it reads it through `git`, the one process this file spawns: the set that comes back is
/// the input under test, not ambient state.

/// The pattern, the allowlist and the line scan moved to `scripts/home-path.js` (`S1` of
/// `odd/tasks/what-no-gate-sees.md`, `I-121`): two readers cannot disagree about a rule one module owns.
/// **The fixtures stay here.** They are the proof that the pattern works, and moving them beside the pattern
/// would let one edit weaken both, in a file nothing can redden.

/** The smallest tracked set this gate is written for: a smaller answer came from the wrong directory. */
const TRACKED_FLOOR = 300;

test('no tracked file names a home directory that is not a placeholder', async () => {
  const collector = createCollector();

  // Inside the body and never at module scope: a `git` that refuses must redden this one test, not unload the
  // file and take the other assertions with it.
  const files = await trackedFiles(collector, ROOT);
  assert.notEqual(
    files,
    null,
    'git ls-files did not answer from the repository root, so the tracked set this gate is about could not be read at all',
  );
  assert.ok(
    files.length >= TRACKED_FLOOR,
    `git ls-files answers ${files.length} tracked files, and this gate is written for at least ${TRACKED_FLOOR}: a set that small is a listing taken from the wrong directory, and every assertion below would be green over almost nothing`,
  );

  // The allowlist's authority is the page, not this file (`S4`, `S2`): a ninth entry is admitted in
  // `docs/testing.md` first, and a module array that drifted from the table would enforce a list nobody can
  // find. The first cell of each row is what names placeholders; the prose cells quote file names.
  const allowlistPage = read('docs', 'testing.md');
  const tableStart = allowlistPage.indexOf('| Entry | Why it is not an account |');
  assert.notEqual(tableStart, -1, 'docs/testing.md carries no placeholder table, so the allowlist has no page');
  const documented = allowlistPage
    .slice(tableStart, allowlistPage.indexOf('\n\n', tableStart))
    .split('\n')
    .filter((row) => row.startsWith('|') && !row.startsWith('| Entry') && !/^\|\s*-+/.test(row))
    .flatMap((row) => [...row.split('|')[1].matchAll(/`([^`]+)`/g)].map((match) => match[1]));
  assert.deepEqual(
    [...documented].sort(),
    [...PLACEHOLDERS].sort(),
    'the placeholder table in docs/testing.md and the allowlist this gate reads disagree: the page is the authority, and the module follows it',
  );

  // A gate that compares nothing is green for ever, so the pattern and the list are proved on a string
  // assembled here, a piece at a time: written out whole in this file it would be a hit of this gate's own
  // making, which is how the first version of this plan failed on its own document.
  const fixture = ['C:', '\\', 'Users', '\\', '<user>', '\\', 'AppData', '\\', 'Local'].join('');
  const probed = [...fixture.matchAll(HOME)];
  assert.equal(
    probed.length,
    1,
    `the pattern finds ${probed.length} hits in the fixture it exists to match, and it must find exactly one: a pattern that finds none is a gate that is green over every tree`,
  );
  assert.equal(
    probed[0][1],
    '<user>',
    'the pattern captured something other than the placeholder whole, and a placeholder split at its own `>` is the form that made a real line fail once',
  );

  // Binary is decided by the repository's own attribute, over the whole set in one call: a hand-kept
  // extension list drifts from `.gitattributes` and starts reading image bytes as text.
  const attributes = await collector.git(['check-attr', '--stdin', '-z', 'binary'], {
    cwd: ROOT,
    input: files.map((file) => `${file}\0`).join(''),
  });
  assert.ok(
    attributes.ok && attributes.code === 0,
    `git check-attr did not answer for the tracked set, so this gate cannot tell a binary from a text file: ${(attributes.stderr ?? '').trim()}`,
  );

  const fields = (attributes.stdout ?? '').split('\0');
  const binary = new Set();
  for (let index = 0; index + 2 < fields.length; index += 3) {
    // A triple is the path, the attribute, and the answer: `set` is what `.gitattributes` says for a pattern
    // like `*.jpg binary`, and any other answer leaves the path in the comparison.
    if (fields[index + 2] === 'set') binary.add(fields[index]);
  }

  // The red path is exercised here, on a string assembled a piece at a time, for the reason the fixture above
  // exists: a gate whose only red is a mutation run once by hand is a gate nobody has to keep working.
  const refused = scanLine(['C:', '\\', 'Users', '\\', 'acct', 'nowhere'].join(''));
  assert.equal(
    refused.offences.length,
    1,
    `the line this gate exists to refuse produced ${refused.offences.length} offence(s), and it must produce exactly one: without this, deleting the push below leaves the floor and the fixture green over a gate that compares nothing`,
  );

  const offences = [];
  let compared = 0;
  let hits = 0;
  let placeholderTails = 0;

  for (const file of files) {
    if (binary.has(file)) continue;

    let text;
    try {
      text = readFileSync(join(ROOT, file), 'utf8');
    } catch (error) {
      assert.fail(`${file} is tracked and not binary, and this gate could not read it: ${error.message}`);
    }
    compared += 1;

    // The split, the terminator and the scan are `scripts/home-path.js`'s (`F8`): a copy of them here was a second
    // rule, and the copy could not see a carriage return the index keeps. A line is still the unit, so a match may
    // not cross a line break: a path wrapped across two lines is the two halves it is, and the halves are what this
    // reads. The counters and the message shape are this gate's, unchanged.
    const scanned = scanText(text);
    hits += scanned.hits;
    for (const offence of scanned.offences) {
      offences.push(`${file}:${offence.line}:${offence.column} — ${offence.message}`);
      if (offence.placeholderTail) placeholderTails += 1;
    }
  }

  assert.ok(
    compared >= TRACKED_FLOOR,
    `${compared} text files were compared and this gate is written for at least ${TRACKED_FLOOR}: a .gitattributes that marked every file binary would empty this comparison and leave it green`,
  );

  assert.deepEqual(
    offences,
    [],
    [
      `${offences.length} home-directory hit(s) over ${compared} text files (${hits} hits compared, ${binary.size} binaries skipped) are not a placeholder:`,
      ...offences,
      `accepted placeholders, compared for equality with the capture: ${PLACEHOLDERS.join(', ')}; the criterion and every entry are in docs/testing.md, beside the admission rule`,
      ...(placeholderTails === 0
        ? ['a hit that ends outside a path byte is a defect in this gate, reported rather than answered by widening the list']
        : []),
      'a real home directory is written <user> in the file; it is never an entry above',
    ].join('\n'),
  );
});

/// The rule the gate above reads, proved at its own boundary: a text block is split into lines, one terminator is
/// not part of a line, and an offence keeps its line number. A tracked CRLF fixture cannot make this case — the gate
/// this file is would refuse it — so the block is a string assembled here, a piece at a time, the way every other
/// fixture in this repository is (`S4`).

/** A home path ending with the placeholder: the shape a capture pasted at the end of a line arrives in. */
const PLACEHOLDER_TAIL = ['C:', '\\', 'Users', '\\', ['<', 'user', '>'].join('')].join('');

test('scanText reads a CRLF line without its terminator, so the placeholder that ends it still offends', () => {
  const scanned = scanText(`a\r\nPasted: ${PLACEHOLDER_TAIL}\r\n`);

  assert.equal(scanned.hits, 1, `${scanned.hits} hit(s) over a line carrying one home path, and it must be one`);
  assert.equal(
    scanned.offences.length,
    1,
    `${scanned.offences.length} offence(s) over a line that ends with the placeholder: the carriage return git printed after it is the terminator, not the byte that makes the capture a path`,
  );
  assert.equal(
    scanned.offences[0].line,
    2,
    `the offence is reported at line ${scanned.offences[0].line}, and the offending line is the second one`,
  );
  assert.match(
    scanned.offences[0].message,
    /reaches the end of the line: yes/,
    `the offence is not the one a line ending in the placeholder earns: ${scanned.offences[0].message}`,
  );
});

test('the same block with LF terminators reports the same offence, because the terminator is not the finding', () => {
  const lf = scanText(`a\nPasted: ${PLACEHOLDER_TAIL}\n`);
  const crlf = scanText(`a\r\nPasted: ${PLACEHOLDER_TAIL}\r\n`);

  assert.equal(lf.offences.length, 1, `${lf.offences.length} offence(s) over an LF block that ends with the placeholder`);
  assert.equal(lf.offences[0].line, 2, `the LF offence is reported at line ${lf.offences[0].line}`);
  assert.deepEqual(
    lf.offences,
    crlf.offences,
    'the two terminators describe different offences, so one of them is being read as content',
  );
});

/// Two readings of the same byte, and only one of them is the rule: a carriage return is a terminator where it ends
/// the line and content everywhere else. The control below is deliberately green under either strip, so it pins the
/// reading rather than the code; the case after it is the one that tells the two strips apart.

test('a carriage return followed by content is content, and this control answers the same under either strip', () => {
  const scanned = scanText(`a\r\nPasted: ${PLACEHOLDER_TAIL}\rX\r\n`);

  assert.equal(scanned.hits, 1, `${scanned.hits} hit(s) over a line carrying one home path, and it must be one`);
  assert.equal(
    scanned.offences.length,
    0,
    `${scanned.offences.length} offence(s) over a placeholder with content after it: a capture that does not reach the end of its line is the accepted form, and this control is deliberately green under a \`\\r$\` strip and under a global one — it pins the reading, not the strip`,
  );
  assert.equal(
    scanned.hits,
    1,
    'the hit is not what is at stake here: the placeholder is accepted because the line continues, whatever was stripped',
  );
});

test('exactly one terminator is removed, so a line ending in two carriage returns keeps the second as content', () => {
  const scanned = scanText(`a\r\nPasted: ${PLACEHOLDER_TAIL}\r\r\n`);

  assert.equal(scanned.hits, 1, `${scanned.hits} hit(s) over a line carrying one home path, and it must be one`);
  assert.equal(
    scanned.offences.length,
    0,
    `${scanned.offences.length} offence(s) over a line ending \`\\r\\r\`: one terminator is removed, and the second carriage return is content — a strip that removed both would leave the placeholder at the end of the line and report an offence here, which is the declared limitation rather than a finding`,
  );
});

/// The two families the gate could not see (`S1` of `odd/tasks/home-path-families.md`, `I-124`), proved in both
/// directions because a wider pattern fails in the other one first: the shapes that spell a name are refused, and
/// the shapes this repository already writes are accepted. Each fixture is assembled a piece at a time with the
/// split **inside the capture** (`S4`): a whole path written here would be a hit of this gate's own making, since
/// this file is one of the files it reads. Each label names the shape and never the capture — a red test is not the
/// capture this rule exists to keep out of the tree, and neither is a failure message.

/** The ten shapes that carry a name: the column each marker opens at, and whether it stops at the line's end. */
const OFFENDING_FAMILIES = [
  {
    label: 'the `/home` family opening the line, a segment and then a tail',
    fixture: ['/home/', 'acct', '/x'].join(''),
    column: 1,
    atEnd: false,
  },
  {
    label: 'the tilde family opening the line, a segment and then a tail',
    fixture: ['~', 'acct', '/x'].join(''),
    column: 1,
    atEnd: false,
  },
  {
    label: 'the tilde family after a space, at the end of the line',
    fixture: `Pasted: ${['~', 'acct'].join('')}`,
    column: 9,
    atEnd: true,
  },
  {
    label: 'the `Users` family behind a literal path with a doubled separator',
    fixture: ['\\\\?\\C:', '\\', 'Users', '\\', 'acct', '\\', 'x'].join(''),
    column: 8,
    atEnd: false,
  },
  {
    label: 'the `/home` family after a shell redirect, the boundary the `>` in the class exists for',
    fixture: ['echo done >>/home/', 'acct', '/log'].join(''),
    column: 13,
    atEnd: false,
  },
  {
    label: 'the `/home` family behind a `file://` URL, where the marker follows a separator',
    fixture: ['file:///home/', 'acct', '/x'].join(''),
    column: 8,
    atEnd: false,
  },
  {
    label: 'the `/home` family after the colon of a `PATH` entry',
    fixture: ['PATH:/home/', 'acct', '/bin'].join(''),
    column: 6,
    atEnd: false,
  },
  {
    label: 'the tilde family after a separator, the web home spelling the boundary refuses on purpose',
    fixture: ['path/~', 'acct', '/x'].join(''),
    column: 6,
    atEnd: false,
  },
  {
    label: 'the tilde family inside a URL, where the marker follows a separator',
    fixture: ['https://host/~', 'acct', '/repo'].join(''),
    column: 14,
    atEnd: false,
  },
  {
    label: 'the tilde family after a shell redirect written with two `>`',
    fixture: ['echo >>~', 'acct', '/x'].join(''),
    column: 8,
    atEnd: false,
  },
];

test('each family that spells a name is one offence, at its marker, with where it ends', () => {
  const problems = [];

  for (const { label, fixture, column, atEnd } of OFFENDING_FAMILIES) {
    const scanned = scanLine(fixture);
    const [offence] = scanned.offences;
    if (scanned.hits !== 1) {
      problems.push(
        `${label}: ${scanned.hits} hit(s) on a line carrying exactly one home path, and it must be one: a family the pattern does not carry is a family this gate is green over`,
      );
    } else if (scanned.offences.length !== 1) {
      problems.push(
        `${label}: ${scanned.offences.length} offence(s) over a shape that spells a name, and it must be one: an accepted non-placeholder is the leak, and a doubled offence is one line reported twice`,
      );
    } else {
      if (offence.column !== column) {
        problems.push(
          `${label}: the offence is reported at column ${offence.column}, and the marker the reading is about opens at column ${column}`,
        );
      }
      const ends = `reaches the end of the line: ${atEnd ? 'yes' : 'no'}`;
      if (!offence.message.includes(ends)) {
        problems.push(
          `${label}: the message does not say \`${ends}\`, and it must: ${offence.message}`,
        );
      }
      if (offence.placeholderTail) {
        problems.push(`${label}: the capture was read as a placeholder with a tail, and it carries no placeholder at all`);
      }
    }
  }

  assert.deepEqual(problems, [], problems.join('\n'));
});

/** The fifteen shapes that carry no name, each with the number of hits it must earn: zero, or one accepted hit. */
const ACCEPTED_FAMILIES = [
  { label: 'a directory that is named `home` but is relative', fixture: ['src/home/', 'acct'].join(''), hits: 0 },
  { label: 'the bare tilde of a shell and a tail', fixture: ['~', '/x'].join(''), hits: 0 },
  { label: 'a dotfile under the bare tilde', fixture: ['~', '/.npmrc'].join(''), hits: 0 },
  { label: 'the `HOME` variable and a tail', fixture: ['$HOME', '/x'].join(''), hits: 0 },
  { label: 'the Windows profile variable and a tail', fixture: ['%USERPROFILE%', '\\', 'x'].join(''), hits: 0 },
  { label: 'a version range, where the tilde precedes a digit', fixture: ['~', '5.9.2'].join(''), hits: 0 },
  { label: 'an approximation, where the tilde precedes a digit', fixture: ['~', '400'].join(''), hits: 0 },
  { label: 'markdown strike-through', fixture: ['~~', 'struck', '~~'].join(''), hits: 0 },
  { label: 'a short name with a digit, where the tilde follows a word', fixture: ['RUNNER', '~', '1'].join(''), hits: 0 },
  { label: 'a pre-release, where the tilde follows a digit', fixture: ['1.0.0', '~', 'rc1'].join(''), hits: 0 },
  {
    label: 'a placeholder after the `/home` marker, mid-line',
    fixture: `Pasted: ${['/home/', '<user>', '/x'].join('')} and the line goes on`,
    hits: 1,
  },
  { label: 'a capitalised `Home` component after the line-open separator', fixture: ['/Home/', 'acct', '/x'].join(''), hits: 0 },
  { label: 'an upper-cased `HOME` component after the line-open separator', fixture: ['/HOME/', 'acct', '/x'].join(''), hits: 0 },
  { label: 'a capitalised `Home` component in a drive path', fixture: ['C:/Home/', 'acct', '/file.js'].join(''), hits: 0 },
  { label: 'a backslash `home` marker in a drive path, where the rule looks for a forward slash', fixture: ['C:\\home\\', 'acct'].join(''), hits: 0 },
];

test('the fifteen shapes that carry no name are accepted, which is the half a wider pattern breaks first', () => {
  const problems = [];

  for (const { label, fixture, hits } of ACCEPTED_FAMILIES) {
    const scanned = scanLine(fixture);
    if (scanned.hits !== hits) {
      problems.push(
        `${label}: ${scanned.hits} hit(s) and this line carries ${hits}: a family that reaches a shape carrying no name is the false positive that blocks a contributor's commit`,
      );
    }
    if (scanned.offences.length !== 0) {
      problems.push(
        `${label}: ${scanned.offences.length} offence(s) over a line that carries no name, and it must be none: ${scanned.offences[0]?.message ?? 'no message'}`,
      );
    }
  }

  assert.deepEqual(problems, [], problems.join('\n'));
});

test('the same placeholder is accepted mid-line and refused where it ends the line (S1)', () => {
  // The two halves of one rule, in one case: a placeholder is accepted where it finishes a path, because the byte
  // after it says where the segment stopped, and a capture that reaches the end of the line has no such byte. The
  // tilde family cannot reach a placeholder at all — its name starts with a letter — so the rule is proved on the
  // `/home` family, which is where a redacted path is pasted.
  const midLine = scanLine(`Pasted: ${['/home/', '<user>', '/x'].join('')} and the line goes on`);
  const atEnd = scanLine(`Pasted: ${['/home/', '<user>'].join('')}`);

  assert.equal(
    midLine.hits,
    1,
    `${midLine.hits} hit(s) over a placeholder after the marker, and it must be one: this case measures the acceptance rule and not the pattern`,
  );
  assert.equal(
    midLine.offences.length,
    0,
    `${midLine.offences.length} offence(s) over a placeholder that a later byte finishes: the line continues, so the capture is a path segment and one of the eight`,
  );
  assert.equal(
    atEnd.hits,
    1,
    `${atEnd.hits} hit(s) over the same placeholder ending the line, and it must be one: the two halves are one rule and one match`,
  );
  assert.equal(
    atEnd.offences.length,
    1,
    `${atEnd.offences.length} offence(s) over a capture that reaches the end of the line, and it must be one: at the end of a line there is no byte to say where the segment stopped, and a placeholder that ends the line is reported rather than accepted`,
  );
  assert.match(
    atEnd.offences[0].message,
    /reaches the end of the line: yes/,
    `the offence over the capture that ends the line does not say so: ${atEnd.offences[0].message}`,
  );
});
