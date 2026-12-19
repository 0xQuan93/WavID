// Host-only settlement chrome for the card stream strip.
// The studio never invents a Spotify stream count, settlement bonus, or earnings
// figure from the public observation. WaveWarz passes a value when it has one.

const DEFAULT_EYEBROW = 'Spotify stream equivalent';
const EMPTY_METRIC = 'Host-supplied';
const EMPTY_NOTE = 'No settlement stream count is in this observation.';
const SUPPLIED_NOTE = 'Host settlement figure. It does not shape material-v1.';
const NOTE_LIMIT = 160;

function cleanNote(value) {
  if (value == null) return '';
  const text = String(value).replace(/\s+/g, ' ').trim();
  if (!text || text.length > NOTE_LIMIT) return '';
  return text;
}

function readCount(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(value)) return null;
    return value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d{1,15}$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (!Number.isSafeInteger(n) || n < 0) return null;
    return n;
  }
  return null;
}

export function formatStreamEquivalent(count) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(count);
}

/**
 * Normalize an optional host-injected stream equivalent for the card strip.
 *
 * Accepted shapes:
 * - a non-negative safe integer (or digit string)
 * - `{ streamEquivalent | value | count, note? }`
 *
 * Anything else, including observation fields such as `totalEarningsSol`,
 * yields the empty "Host-supplied" placeholder. This helper does not read an
 * artist record.
 */
export function resolveHostStreamStrip(input = null) {
  let raw = input;
  let note = '';
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    note = cleanNote(raw.note);
    raw = Object.hasOwn(raw, 'streamEquivalent')
      ? raw.streamEquivalent
      : Object.hasOwn(raw, 'value')
        ? raw.value
        : Object.hasOwn(raw, 'count')
          ? raw.count
          : null;
  }

  const count = readCount(raw);
  if (count === null) {
    return {
      supplied: false,
      eyebrow: DEFAULT_EYEBROW,
      metric: EMPTY_METRIC,
      note: EMPTY_NOTE,
      count: null,
    };
  }

  return {
    supplied: true,
    eyebrow: DEFAULT_EYEBROW,
    metric: formatStreamEquivalent(count),
    note: note || SUPPLIED_NOTE,
    count,
  };
}
