/**
 * A path renders the shape, not the account (`S1`-`S8` of `odd/tasks/path-rendering.md`).
 *
 * One helper, because every surface that prints a path must spell it the same way (`S2`): the finding's
 * location and a target fact in `render-human.js`, the plan list and the apply line in `plan.js`. A rule
 * that covered three of the four would leave the account in every `init --apply` capture, which is worse
 * than not having the rule at all.
 *
 * The substitution comes first and it is not gated by length (`S3`): a value is substituted, then
 * shortened if it does not fit, so the tail --- the part that identifies the file --- survives on either
 * path. The threshold that decides whether a value is shortened never decides whether it is substituted.
 */

/**
 * The segment that follows `Users` or `home`, with the head that carries the word and its separators.
 *
 * Case-insensitive (`S1`), across one or more of either separator, so the doubled `Users\\me` a
 * JSON-shaped fact carries is the same rule as `C:\Users\me`, and `c:/users/me` is the same rule again.
 * The segment stops at `:` because a `:line` suffix is the report's and not part of the directory:
 * swallowing it would drop the line number the reader needs.
 *
 * An already-written `<user>` is a match too, and `substituteHome` leaves it as it is, so the helper is
 * idempotent and applying it twice cannot widen the placeholder.
 */
const HOME_SEGMENT = /((?:^|[\\/])(?:Users|home)[\\/]+)([^\\/:]+)/gi;

/**
 * Renders the account as `<user>` (`S1`). Unconditional: whatever the length, whatever the flag.
 *
 * A directory legitimately named `Users` or `home` that is not a home is **accepted collateral**: the
 * rule cannot tell the difference, the hygiene gate has the same blind spot, and a wrong `<user>` costs a
 * reader nothing while a leaked account costs them. This is a decision the spec records, not an oversight
 * this comment apologises for.
 *
 * The spelling is `<user>` and not `…`, `~` or `<home>` (`S7`): it is the spelling `I-118` establishes,
 * `docs/testing.md` carries it on the allowlist the gate reads, `…` would collide with the middle cut, `~`
 * is invisible to the gate, and `<home>` reddens the gate on the tool's own output. The bytes we print are
 * bytes the gate accepts.
 *
 * @param {string} text the value a surface is about to print
 * @returns {string} the same value with every account-shaped segment replaced
 */
export function substituteHome(text) {
  if (typeof text !== 'string' || text === '') return text;
  return text.replace(HOME_SEGMENT, (match, head, segment) =>
    segment === '<user>' ? match : `${head}<user>`,
  );
}

/**
 * Shortens a long value in the middle, keeping both ends. Deterministic by construction: the same input
 * always yields the same output, and the cut points depend only on the length (`S6`). The 60/40 split is
 * the one `docs/spec/report.md` already requires of the shortening this batch extends: the head is what
 * orients a reader and the tail is what identifies the file.
 * @param {string} text
 * @param {number} max
 * @returns {string}
 */
function shorten(text, max) {
  if (text.length <= max) return text;
  if (max <= 1) return '…';
  const keep = max - 1;
  const head = Math.ceil(keep * 0.6);
  const tail = keep - head;
  return `${text.slice(0, head)}…${tail > 0 ? text.slice(-tail) : ''}`;
}

/**
 * The one rendering of a machine path: substituted, then shortened if it does not fit (`S3`).
 * @param {string} text
 * @param {number} max the room the value has on its line, in columns
 * @returns {string}
 */
export function renderPath(text, max) {
  return shorten(substituteHome(text), max);
}
