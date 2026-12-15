/**
 * One scanner, four readers (`S1` of `odd/tasks/what-no-gate-sees.md`, `I-121`).
 *
 * A capture pastes whatever a shell printed, and the account name in it is the part that outlives the capture:
 * indexed, public and permanent. The tree gate (`tests/docs-contract.test.js`) compares every tracked file; a
 * pull request body, a pull request title and a commit message are not the tree, and they are read by
 * `scripts/check-pr-policy.js` and `scripts/check-commits.js`; and the commit itself takes neither the tree nor a
 * message but the index, which `scripts/check-staged.js` reads (`S6`). All four take the rule from here, and what
 * each one imports is the split that keeps them one rule: the tree gate imports the pattern, the allowlist and the
 * scan, because it is also where the list is held against the page that owns it; the three capture readers — the
 * policy, the message check and the hook — import the scan alone, because what they read is a line of text and not
 * a tree.
 *
 * The fixtures that prove the pattern stay in `tests/docs-contract.test.js` (`S1`): a self-check beside the
 * thing it checks would let one edit weaken both, in a file nothing can redden.
 *
 * Two shapes live here, and only one of them is a rule. `HOME` decides what offends: it is what the tree gate and
 * the three capture readers refuse. `HOME_SHAPED` decides what renders: it is the wider shape a command redacts,
 * so a relative `…/home/<user>/…` that `HOME` deliberately ignores — a directory named `home`, not an account — is
 * still reprinted as `<user>`. A reader that took `HOME` for that job would print the segment it must redact.
 *
 * `scripts/` is outside `package.json`'s `files`, so the tarball does not grow by this module.
 */

/**
 * The rule `S3` pins, with its alternatives named rather than left to one character class: one alternative per
 * family a person writes a home directory in, so the pattern and its cases can be read side by side.
 *
 * The `g` flag matches every occurrence on a line. Case is stated per marker rather than by an `i` flag on the
 * rule: `Users` keeps every casing through its own classes, because a Windows path is case-insensitive; `/home`
 * is lowercase only, because a POSIX path is case-sensitive; and the tilde takes its name in either case through
 * its own `[A-Za-z]` class. `HOME_SHAPED` keeps its `gi` flags untouched — `docs/spec/report.md:267` requires the
 * rendering shape to stay case-insensitive — so a capitalised `Home` renders while `/Home/<name>/x`,
 * `/HOME/<name>/x` and `C:/Home/<name>/file.js` are accepted by the rule.
 *
 * `Users` needs no boundary because it is not a word a path can contain by accident; the other two share one
 * boundary lookbehind, written once in front of a group holding both markers, and they open only where one of
 * `^`, whitespace, `"`, `'`, `` ` ``, `=`, `:`, `(`, `,`, `;`, `[`, `{`, `>` or `/` sits in front of them, so a
 * relative directory that happens to be called `home` is the directory it looks like. The `>` is a shell
 * redirect: appending to a log under a home path is a capture position, and a class without it leaves
 * `echo done >>` and the path that follows it invisible; the `/` is what makes a `file:///` URL and a doubled
 * separator positions, and it stays in the class on purpose, so `path/~<name>/x`, `https://host/~<name>/repo`
 * and `echo >>~<name>/x` are refused: a `~<name>` segment after a separator is a web home spelling and cannot
 * be told apart from an account name in a path. The set carries `/` and not `\`, so `C:/home/<name>` is read
 * while `C:\home\<name>` is not — and a backslash in the set would not close that hole, because the marker is a
 * forward-slash `/home`: a Windows path reaches this rule through `Users`, which needs no boundary, never
 * through a `home` component. A component before the marker keeps it out too, so `/var/home/<name>` — a home
 * under a parent directory — reads green, the same way `src/home/<name>` reads green because it is not one.
 *
 * The tilde's name starts with a letter. The letter rule excludes `~5.9.2`, `~400` and `~~struck~~`: the boundary
 * opens at the line start and the letter rule rejects the second character, so a range, an approximation and
 * markdown strike-through are not accounts. The boundary excludes `RUNNER~1` (a digit follows the tilde, so
 * either guard would) and `1.0.0~rc1` (the boundary is the only guard): a short name and a pre-release are not
 * accounts. `~<user>` is therefore not matched at all — a placeholder carries no name, and it is not captured to
 * be accepted.
 */
export const HOME = /[Uu][Ss][Ee][Rr][Ss][\\/]+(?<users><[A-Za-z0-9_-]+>|[A-Za-z0-9_….-]+)|(?<=^|[\s"'`=:(,;,[{>/])(?:\/home[\\/]+(?<home><[A-Za-z0-9_-]+>|[A-Za-z0-9_….-]+)|~(?<tilde>[A-Za-z][A-Za-z0-9_.-]*))/g;

/**
 * The shape the renderer reads, and explicitly **not** the gate's rule.
 *
 * It is wider on purpose: any `Users` or `home` followed by a separator and then a segment, wherever it sits on
 * the line, with no boundary and no name-shaped check. What renders is every home-shaped segment there is, so the
 * relative `…/home/<user>/…` the rule above ignores is redacted rather than printed, and the short name it would
 * refuse is not what this reader is asked about. Two readers, one shape each, and the difference is the sentence
 * at the top of this file.
 */
export const HOME_SHAPED = /(?:Users|home)[\\/]+([^\\/:]+)/gi;

/**
 * Every segment a hit may carry, compared for equality with the capture and never by prefix, so `members` is
 * not `me`. The criterion the list is admitted by, and the defence of each entry, are in `docs/testing.md`
 * beside the admission rule; a real home directory is written `<user>` and is never added here.
 */
export const PLACEHOLDERS = ['…', '...', 'you', 'me', 'someone', '<user>', '<name>', '<username>'];

/**
 * Every line of a text block, scanned: what one whole file, body or message contributes, in the shape the gate
 * builds its offences in.
 *
 * The unit is the line, and the terminator is not part of it. `git grep` prints a CRLF index's line with its `\r`
 * still on it, and a `\r` after the capture is where a byte after the placeholder belongs, so reading it as content
 * is green over exactly the line this rule refuses (`F1`). The declared limitation: exactly one terminator is
 * removed, so a line ending `\r\r` keeps its second carriage return as content — the same `\r$` reading `parseGrep`
 * makes, and `tests/docs-contract.test.js` pins both halves.
 * @param {string} text
 * @returns {{ hits: number, offences: { line: number, column: number, message: string, placeholderTail: boolean }[] }}
 */
export function scanText(text) {
  const offences = [];
  let hits = 0;

  for (const [index, raw] of String(text ?? '').split('\n').entries()) {
    const scanned = scanLine(raw.replace(/\r$/, ''));
    hits += scanned.hits;
    for (const offence of scanned.offences) {
      offences.push({ line: index + 1, ...offence });
    }
  }

  return { hits, offences };
}

/**
 * What one line contributes: how many hits it carried, and the offences described without ever printing the
 * segment. Pure, so the red path is proved on a string assembled in a test instead of on a mutation somebody
 * ran once by hand and never again.
 * @param {string} line
 * @returns {{ hits: number, offences: { column: number, message: string, placeholderTail: boolean }[] }}
 */
export function scanLine(line) {
  const found = [...line.matchAll(HOME)];
  const offences = [];
  for (const match of found) {
    // One alternative per family, so which group carries the segment depends on which family matched. The
    // `Users` branch is first and its group is numbered `1`, which is what the gate's own fixture reads.
    const segment = match.groups.users ?? match.groups.home ?? match.groups.tilde;
    const atEnd = match.index + match[0].length === line.length;
    // A placeholder is accepted where it finishes a path. A capture that reaches the end of the line has no
    // byte after it to say where the segment stopped, and S3 makes that a defect in this gate: reported, never
    // answered by accepting whatever it captured.
    if (!atEnd && PLACEHOLDERS.includes(segment)) continue;
    const tail = PLACEHOLDERS.find((entry) => segment.length > entry.length && segment.startsWith(entry));
    offences.push({
      column: match.index + 1,
      placeholderTail: tail !== undefined,
      message: `${found.length} hit${found.length === 1 ? '' : 's'} on this line, capture length ${segment.length}, reaches the end of the line: ${atEnd ? 'yes' : 'no'}${tail === undefined ? '' : `, and the capture is the placeholder ${tail} followed by ${segment.length - tail.length} more byte(s): a period after a placeholder is the line's to fix, not the list's`}`,
    });
  }
  return { hits: found.length, offences };
}
