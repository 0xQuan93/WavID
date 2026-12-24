/**
 * Assemble a frozen checkpoint for material-v1 generation.
 *
 * Preference order for each field:
 * 1. explicit `checkpoint` argument from the host
 * 2. per-artist `roster.checkpoints[artistKey]`
 * 3. roster snapshot fields (`checkedAt` / `retrievedAt`, `snapshotSha256`, `sources`)
 *
 * `revision` and `freshness` are copied from the explicit checkpoint or the
 * held per-artist record when present, so an imported lineage is preserved.
 * Never invents `checkedAt`. A missing observation time would either fail
 * validation or, if defaulted to "now", change the source commitment.
 * Returns null when no usable timestamp is available.
 */
export function checkpointForArtist(roster = null, artist = null, checkpoint = null) {
  const explicit = checkpoint && typeof checkpoint === 'object' && !Array.isArray(checkpoint)
    ? checkpoint
    : null;
  const key = typeof artist?.artistKey === 'string' ? artist.artistKey : '';
  const held = key && roster?.checkpoints && typeof roster.checkpoints === 'object'
    ? roster.checkpoints[key]
    : null;
  const heldRecord = held && typeof held === 'object' && !Array.isArray(held) ? held : null;

  const checkedAt = pickTimestamp(
    explicit?.checkedAt,
    heldRecord?.checkedAt,
    roster?.checkedAt,
    roster?.retrievedAt,
  );
  if (!checkedAt) return null;

  const result = {
    checkedAt,
    rosterSnapshotSha256: pickSnapshot(
      explicit?.rosterSnapshotSha256,
      heldRecord?.rosterSnapshotSha256,
      roster?.snapshotSha256,
    ),
    sources: pickSources(explicit?.sources, heldRecord?.sources, roster?.sources),
  };

  copyOwn(result, 'revision', explicit, heldRecord);
  copyOwn(result, 'freshness', explicit, heldRecord);
  return result;
}

function copyOwn(target, key, ...records) {
  for (const record of records) {
    if (record && Object.hasOwn(record, key)) {
      target[key] = record[key];
      return;
    }
  }
}

function pickTimestamp(...candidates) {
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value;
  }
  return null;
}

function pickSnapshot(...candidates) {
  for (const value of candidates) {
    if (value === undefined) continue;
    return value == null ? null : value;
  }
  return null;
}

function pickSources(...candidates) {
  for (const value of candidates) {
    if (Array.isArray(value)) return value;
  }
  return [];
}
