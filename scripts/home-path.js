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
 * `scripts/` is outside `package.json`'s `files`, so the tarball does not grow by this module.
 */

/**
 * The pattern `S3` pins, with its two alternatives named rather than left to one character class.
 *
 * The `g` and `i` flags are part of it: a capture is matched wherever it appears on a line, and the spelling of
 * a home directory is not what makes it one.
 */
export const HOME = /Users[\\/]+(<[A-Za-z0-9_-]+>|[A-Za-z0-9_….-]+)/gi;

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
    const segment = match[1];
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
