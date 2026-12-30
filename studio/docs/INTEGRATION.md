# WaveWarz integration handoff

WavID Browser Studio translates a frozen, public artist observation into a
deterministic visual identity preview. The intended home is WaveWarz.info: the
site supplies its route, account context and eventual persistence; the studio
supplies the versioned mapping, renderer and inspection experience. A static
demo can run independently on GitHub Pages, entirely on each visitor's device.
There is no generation service to keep running on the artist's computer.

This implementation is a step toward the [WavID thesis](https://wavewarz.info/wavid).
The thesis describes a broader identity lineage and evidence system. Browser
generation does not implement that complete protocol.

## Reusable modules

| Module | Responsibility | Host responsibility |
| --- | --- | --- |
| `src/core/index.mjs` | Normalize observations, validate reconciled records, assemble frozen checkpoints (`checkpointForArtist`), derive definitions, verify portable files | Supply observations and explicit checkpoint time; preserve original versions |
| `src/renderer/index.ts` | React/SVG artwork at an explicit frame | Transport, visibility, reduced motion, layout and error handling |
| `src/studio/WavIdStudio.jsx` | Embeddable studio, with collection, transport, inspector and export controls | Supply navigation, account context and any persistence |
| `src/battle/` | Delayed live-battle observation and dual material-v1 preview | Keep the poll in the browser. Do not treat it as a checkpoint source |
| `src/card/` | Card URL contract, wave-code layer, scan page, and printable card face | Mount `/wavid/scan` and `/wavid/card/:handle`. Supply the public origin written on the card kit |
| `src/main.jsx` | Standalone React mount, including hash routes for scan and card | Replace with the host's route mounting |
| `public/fixtures/` | Four frozen examples and regression inputs | Present as historical observations; retain source attribution |

The core is browser JavaScript with no dependencies. The renderer uses React and
TypeScript/TSX; use a bundler that handles those files. The card module also
depends on `qrcode` and `jsQR` only for a legacy QR fallback. The card face
itself uses the first-party `wavid-wave-code/1` layer. This source handoff is not
an already-published npm library. Review [third-party notices](../THIRD_PARTY_NOTICES.md)
before incorporating the renderer or the card scanner into another distribution.

## Embed the complete studio

Copy `src/core/`, `src/renderer/`, `src/studio/`, `src/battle/`, `src/card/` and `src/styles.css`
together,
retaining their notices. The component stylesheet is scoped to `.wavid-studio`;
the standalone body's reset is separate in `src/standalone.css` and is not needed
by the host. Render the studio inside the host's client boundary.

```jsx
'use client'; // For hosts using React Server Components, such as Next.js.

import { WavIdStudio } from './wavid/studio/WavIdStudio';
import './wavid/styles.css';

export function WavIdPage({ rosterSnapshot }) {
  return <WavIdStudio initialRoster={rosterSnapshot} />;
}
```

| Prop | Contract |
| --- | --- |
| `initialRoster` | Initial immutable normalized snapshot with `artists`, `checkedAt`, `sources`, and `snapshotSha256`; omit to load frozen examples. Remount with a different React key to replace it externally. |
| `fixtureBaseUrl` | Base URL of the example `index.json` and its fixture files; default `./fixtures/` |
| `loadRoster` | Async function called for explicit roster refresh; accepts `{ signal }`, returns a normalized snapshot; defaults to the public loader |
| `onDefinition` | Receives the current browser definition for host observation; does not authorize a profile write |
| `cardPublicBaseUrl` | Origin written in the card kit and caption. Default `https://wavewarz.info`. Production links are `{origin}/wavid/card/{handle}` |
| `onOpenScan` | Called when the visitor chooses the in-studio scanner. Route this to the host's `/wavid/scan` page |

The frozen collection form can instead provide `artists` and a `checkpoints`
record keyed by `artistKey`, with each value holding that artist's `checkedAt`,
`rosterSnapshotSha256` and `sources`. If using the default examples, copy
`public/fixtures/` to the host's static assets and set `fixtureBaseUrl` to its
actual route. An injected complete snapshot does not require those fixture files.
Use the host's own authenticated write action for future official saves; do not
automatically publish from `onDefinition`.

The injected loader must honor its abort signal and return trusted, normalized
data, not a raw API response. The studio disables import during pending loads and
preserves the current collection on refresh failure. Public refresh has a
30-second successful-request cooldown. Default public loads omit credentials;
the browser does not fetch remote media referenced by artist records.

## Embed artwork only

Copy the core and renderer directories together into the host application's source
tree, retaining notices. Render this component within the site's client boundary
when the host uses server components. The example intentionally supplies a fixed
frame; the caller can change it through transport controls.

```jsx
'use client';

import { useMemo } from 'react';
import { generateDefinition } from './wavid/core/index.mjs';
import { WavIdRenderer } from './wavid/renderer/index';

export function ArtistWavId({ artist, checkpoint, frame = 88 }) {
  const result = useMemo(() => {
    try {
      return { definition: generateDefinition(artist, checkpoint) };
    } catch (error) {
      return { error: error.message };
    }
  }, [artist, checkpoint]);

  if (result.error) return <p role="alert">{result.error}</p>;
  return (
    <figure>
      <WavIdRenderer
        props={result.definition.props}
        frame={frame}
        title={`${artist.displayName} — WavID preview`}
      />
      <figcaption>
        Public observation · {checkpoint.checkedAt} · Artist control unverified
      </figcaption>
    </figure>
  );
}
```

Keep `artist`, `checkpoint`, and generated props immutable. Replace objects when
their contents change. The renderer caches geometry by anatomy and organism
object identity; mutating those objects can invalidate the cache contract.
Validate frame values as finite numbers before passing them from external input.

The SVG has a 1080 × 1080 viewBox, instance-scoped IDs, an accessible title and
description. It performs no fetches and starts no timers. Frame units remain
30 fps with 240 frames in the material-v1 loop. Sampling fewer frames changes
preview smoothness, not identity or the underlying timeline. Begin paused, stop
work in hidden tabs, and respect reduced-motion preferences. Measure actual
phone performance before promising a playback frame rate.

## Public observations and coverage

The standalone loader explicitly requests these two read-only inputs:

```text
https://wavewarz.info/api/public/leaderboards/artists?limit=500
https://wavewarz.info/api/public/leaderboards/songs?sort=volume&limit=500
```

The [official API documentation](https://wavewarz.info/api-docs) describes open
CORS, no API key, Main Event artist totals, Quick Battle song totals, and a maximum
of 500 rows per leaderboard. These endpoints do not establish complete roster or
career coverage. The studio's counts describe the rows it loaded. A missing artist
or song is not evidence of an empty history.

Use `normalizeRoster(artistsPayload, songsPayload, retrievedAt)` to obtain
`artists`, `counts`, `sources`, `checkedAt`, and `snapshotSha256`. For a selected
eligible artist, create the checkpoint as follows (or call
`checkpointForArtist(snapshot, artist)` when the snapshot already carries those
fields):

```js
const checkpoint = {
  checkedAt: snapshot.checkedAt,
  rosterSnapshotSha256: snapshot.snapshotSha256,
  sources: snapshot.sources,
  revision: 1,
  freshness: 'browser-observation',
};
```

Preserve retrieval timestamps and the API's separate update timestamps. Fetch
without account credentials for the public path. Handle failure as a failed
refresh while retaining the current selection. If the host adds automatic
refresh, honor the API's documented 30–60 second cache interval. Freeze the
selected checkpoint before rendering or exporting; a later refresh is new input.

Song identity is grouped by Audius handle. Main Event metadata is joined by
public-name matching, recorded as `matched-by-public-name`; that join can be
ambiguous and does not authenticate the associated wallet or social handle.
Unresolved artists remain visible but cannot generate. Eligibility requires a
stable matching Audius identity, one to 500 distinct reconciled tracks, valid
nonnegative values and matching song/aggregate totals.

For full-roster integration, WaveWarz should provide a stable artist identifier
and a complete, paginated artist checkpoint contract with coverage metadata.
The existing paginated battle feed is not a drop-in replacement for normalized
song totals. Any new aggregation needs explicit reconciliation rules and tests;
do not silently mix it into historic material-v1 checkpoints.

## Live battle panel

`src/battle/` polls `GET /api/public/battles?live=true` from the visitor's
browser while the tab is visible. The gap between checks is at least 30
seconds. A hung check is abandoned after 20 seconds. Requests omit
credentials. There is no websocket, no added backend, and no chain RPC. A
failed check keeps the last successful sample. Every
sample carries an explicit `checkedAt`.

The panel is a delayed observation. Its label is `observed every ~30s · delayed`.
The countdown is counted from the last sample's `endsAt`. When the response
includes a row with `live: true`, that one battle is shown. An empty `battles`
array is a quiet empty state. A successful HTTP response with no battle list
is a failed check and keeps the last sample. Rows with `live: false` are
ignored, including when they are the only row. Pool size is shown as a charts
factor only on Quick Battles.

Each side becomes `wavewarz:audius:<handle>` only from an `https://audius.co`
track link, including handles that contain periods. Off-platform `musicLink`
values (for example an X profile or a project site) are dropped, not rendered
as hrefs. Wallet-only or off-platform Main Event rows stay unresolved and do
not generate. Solana wallets keep their published base58 case. Extra feed
fields such as album art are ignored; the panel does not fetch remote media.
If that key matches an eligible artist in the roster snapshot already loaded,
the panel draws that artist's material-v1 form at frame 88. Pools, volumes,
and factors are status chrome. They are not inputs to
`wavewarz-roster-to-material-v1`.

`wavewarz-battle-overlay-v0` names a future interaction between the two forms.
This version does not change props. When `winnerDecided` and `winnerSide` are
both set, the panel offers a button that reuses the studio's roster refresh.
The snapshot on screen stays until that load finishes. If the winner resolved
to an Audius identity that can generate, the refresh holds a portable export
first so History can run `compareCheckpoints` for that same artist key. The
plan does not call compare by itself and does not rewrite an old snapshot.

## WavID card and phone scan

`src/card/` is the contract for a physical card. Version `wavid-card/1.0`
names the URL. The artwork carries a separate card-only layer, `wavid-wave-code/1`.
There is no QR square on the card face. The default production URL is:

```text
https://wavewarz.info/wavid/card/<audiusHandle>
```

`<audiusHandle>` is the handle already stored on the artist (`identity.audiusHandle`),
not a display name and not a wallet. The artist key remains
`wavewarz:audius:<handle>` with the handle lowercased using `en-US`, the same
rule as roster grouping and live-battle observation. Opening the URL shows a
card page: the material-v1 still when that artist is eligible in the loaded
observation, and a primary link to `https://audius.co/<handle>`. If no handle
is present, or the artist key does not match the handle, the page and the card
export stop. They do not invent an Audius URL.

The static studio cannot use that path directly. Its build uses relative asset
URLs, so deep paths would request assets from the wrong folder. The standalone
app therefore reads the same path from the hash:

```text
http://127.0.0.1:18990/#/wavid/card/<audiusHandle>
http://127.0.0.1:18990/#/wavid/scan
```

`parseCardRoute` accepts the path, the hash, or a full http(s) URL. The scanner reads the wave code first. It accepts a legacy QR only when the
artwork does not decode, then uses the same parser and stays inside the app.
It does not navigate to whatever origin was printed in an unrelated code.
Credentials in a URL are rejected.

WaveWarz.info should mount the React pages on real paths and pass the public
origin into the studio. The scanner and the card page are client components.
Give them the same stylesheet (`src/styles.css`); card screens are scoped to
`.wavid-card`. `CardResolve` adds `card-focal` so the material-v1 still is the
picture and the chrome is a glass HUD. `CardScan` stays on the plain card column.

### Full ID as the focal plane

Use this layout on any host surface that shows a material-v1 identity, including
the wavewarz.info Intelligence artist page. Fans read an ID as a language,
including changes that appear after battles, so the still has to be the full
square and the largest thing in the view. `CardResolve` does that with
`.wavid-card.card-focal`:

- `.card-art` / `.card-art-frame` hold the uncropped 1080×1080 still, sized to
  the largest square that fits the card. It is not an inset thumbnail.
- The default view stays quiet. Hovering the still (or holding a finger on it)
  reveals three phosphor callouts: the loudest song band, battle activity on a
  node, and win ratio on a cavity. Focusing or holding one band, node, or
  cavity reveals that structure. Releasing a touch, or leaving with the
  pointer, clears the callout. Keyboard focus does the same. Reduced motion
  skips transitions; the label still appears.
- `buildAnatomyCallouts` in `src/card/callouts.mjs` joins `props.anatomy` to the
  same ranked-song order as `describeProvenance`. A band label is that song’s
  title, Quick Battle volume, and win/loss record. A node label is aggregate
  battle activity. A cavity label is the Quick Battle win ratio and catalog
  size. Those are the inputs material-v1 already uses. The lines are a view of
  the anatomy points. They do not change seeds, formulas, or hashes.
- The X handle, when `identity.xHandle` is a real handle, and the avatar
  (`profile.imageUrl`, https only) sit at the bottom-left, above the stream
  strip. If no X handle was observed, the Audius handle is shown and is not
  labeled as X.
- The stream strip is host chrome. Pass `hostStreamEquivalent` when WaveWarz has
  a settlement stream count. Omit it (or pass `null`) to keep the
  **Host-supplied** placeholder. `resolveHostStreamStrip` in
  `src/card/host-metrics.mjs` accepts a non-negative safe integer, a digit
  string, or `{ streamEquivalent|value|count, note? }`. It does not read the
  artist observation, `totalEarningsSol`, or any other roster field. A matched
  Main Event win/loss record can be named underneath, with the note that it
  does not shape the ID.

Redeploy `src/card/` and `src/styles.css` together. On Intelligence, mirror the
full-bleed still, the bottom-left handle and avatar, and these anatomy-linked
callouts. Pass settlement data into `hostStreamEquivalent` on `CardResolve`.
Do not invent a stream count inside the card module.

```jsx
'use client';

import { useRouter } from 'next/navigation';
import { CardScan } from './wavid/card/CardScan';
import { CardResolve } from './wavid/card/CardResolve';
import { WavIdStudio } from './wavid/studio/WavIdStudio';
import './wavid/styles.css';

export function ScanRoute() {
  const router = useRouter();
  return <CardScan onResolve={(card) => router.push(card.cardPath)} />;
}

export function CardRoute({ handle, artist, rosterSnapshot, checkpoint, streamEquivalent }) {
  const router = useRouter();
  return (
    <CardResolve
      handle={handle}
      artist={artist}
      roster={rosterSnapshot}
      checkpoint={checkpoint}
      hostStreamEquivalent={streamEquivalent}
      onScan={() => router.push('/wavid/scan')}
    />
  );
}

export function StudioRoute({ rosterSnapshot }) {
  const router = useRouter();
  return (
    <WavIdStudio
      initialRoster={rosterSnapshot}
      cardPublicBaseUrl="https://wavewarz.info"
      onOpenScan={() => router.push('/wavid/scan')}
    />
  );
}
```

`card.cardPath` is `/wavid/card/<encoded handle>`. `CardResolve` links to Audius
only after `resolveAudiusProfile` accepts the handle. The handle in that path
is `identity.audiusHandle`. Matching follows the studio after **Load roster**:
`artistKey` is `wavewarz:audius:<handle>` with the handle lowercased using `en-US`.

Hosts that embed `/wavid/card/:handle` should inject the live roster, or rely
on the studio fallback below, so every birth-eligible WavID can show the
material still. The printed face of that same artist weaves `wavid-wave-code/1`.

Pass `artist` or `roster` when the host already has the observation. Those
props win, and the page does not fetch over them. `roster` uses the same
snapshot shape as `WavIdStudio`'s `initialRoster`. A matching `artist` is
preferred when both are set. An artist-only mount still needs a frozen
observation time: pass `checkpoint` (`checkedAt` required; optional
`rosterSnapshotSha256`, `sources`, `revision`, `freshness`), or put
`checkedAt` / `snapshotSha256` / `sources` on the roster, or include
`roster.checkpoints[artistKey]`. `checkpointForArtist` in
`src/core/checkpoint.mjs` assembles that record. Held per-artist
checkpoints keep `revision` and `freshness` when those fields are present,
so an imported definition regenerates with the same lineage. It never
invents `checkedAt`; without a timestamp the page keeps the Audius link
and shows why the still is missing. `loadRoster({ signal })` replaces the public
loader and must return a normalized snapshot. Public and fixture loads
abort after 20 seconds (`CARD_ROSTER_TIMEOUT_MS`), the same budget as
studio refresh and live-battle polling. `hostStreamEquivalent` is
optional settlement chrome for the stream strip; omit it when the host has
no count.

When neither `artist` nor `roster` is set, `fixtureBaseUrl` still loads the
four frozen examples first. That collection stays the fast offline path.
If the path is absent from it, or no fixture base is set, the page calls
`fetchPublicRoster` in `src/studio/roster.mjs` (the same public leaderboard
loader as **Load roster**), gated by `shouldFetchPublicRoster`. Do not add
an authenticated WaveWarz API for this flow.

A birth-eligible match (`eligibility.canBirth`) can draw the material-v1 still.
An artist on the roster who is not birth-eligible keeps `eligibility.reason`
on the page. The page does not invent a material-v1 preview for that artist.

OxQuan’s Audius handle is `_0xQuan`. The fixture and the card path are
`/wavid/card/_0xQuan`, and `/wavid/card/_0xquan` matches the same artist key
`wavewarz:audius:_0xquan`. The path `oxquan` is the display name. Its artist
key would be `wavewarz:audius:oxquan`, which misses the fixture. When no
artist key matches, and exactly one roster display name or Audius handle
compacts to the same letters and digits, the page opens that artist and shows
the real handle. `/wavid/card/oxquan` therefore opens OxQuan and links to
`https://audius.co/_0xQuan`. The card path it names is `/wavid/card/_0xQuan`.
An exact artist key wins when another artist shares the compacted name. Two
compacted matches, with no artist key, stay unresolved.

**Print WavID card** builds the portrait with `paintCardFace`, which weaves
`wavid-wave-code/1` for that artist’s Audius handle. The face has no QR square.
**Create identity kit** keeps the square still and its
`wavid-browser-artifact/1.0` receipt on that still. For a birth-eligible artist
the kit also includes `card.png`, that same woven face. **Download still**
saves the square material frame.

`cardPublicBaseUrl` must be an origin: `https://wavewarz.info` in production.
`http` is accepted only for localhost and private-network hosts so a phone on
the same LAN can open the text URL. The card dialog can write that URL in hash
form (`{origin}/#/wavid/card/<handle>`) for the demo kit. The woven signal stores
the handle, not the origin. Printed WaveWarz cards should keep the path form
in `card-link.txt`.

From an eligible artist, **Print WavID card** downloads a zip with:

| File | Role |
| --- | --- |
| `card.png` | Portrait face: the still on screen, with the wave-code ring composited on it |
| `card-link.txt` | The card URL the scan resolves to |
| `identity.json` | The existing portable material-v1 definition |
| `READ-ME.txt` | What the scan opens, and what the file does not prove |

The still is the frame already prepared in the studio, rasterized with the
existing PNG path. The zip is the same store-format writer as the identity kit.
The card composite is not a `wavid-browser-artifact/1.0` receipt and does not
change material-v1 seeds, formulas, or frozen fixture hashes. `identity.json`
remains the reproducible checkpoint.

The scan page points the camera at the artwork. It looks for three circular
bullseyes, orients the ring, and reads phosphor ticks that encode the Audius
handle plus 16 Reed-Solomon parity bytes (`wavid-wave-code/1`, at most 30
characters). The center of the ring stays transparent, so the material-v1 still
remains the picture. A handle longer than that is refused: no card and no
Audius URL. The page then opens the card route above. Camera capture requires
a secure context (HTTPS or localhost). Permission, missing-camera, and
unsupported-browser states stay on the page. A photo of the artwork can be
submitted when the camera cannot, and a card link can be pasted. If the
artwork cannot be read, the page says so. It does not invent a profile.

A phone camera app that only understands QR will not open this card by itself.
Use **Scan a WavID card** in the studio, or the host's `/wavid/scan` route.
`BarcodeDetector` and `jsQR` remain a fallback for an older printed QR. They
are not drawn on the card. Notices are in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

To try the text URL on a LAN, set the card base URL to the computer's address,
choose the hash link, and start Vite on the network
(`npx vite --host 0.0.0.0 --port 18990`). Require studio Vite **8.2.6** or
newer before exposing the dev server that way: earlier 8.2.x builds (with
Rolldown below 1.2.18) are vulnerable to CVE-2026-140097 when `--host` is set.
`npm run dev` and `npm run preview` stay on `127.0.0.1` by default. The kit then
contains `http://192.168.x.x:18990/#/wavid/card/<handle>`. The in-app artwork
scanner on that `http` address will usually be blocked; paste the link or serve
the demo over HTTPS. A captured frame can also be chosen from the scan page with
**Use a photo of the artwork**.

The card page lists Audius track permalinks already present on the observation
(`https://audius.co/<handle>/<slug>`). It asks the public Audius resolve API
for a stream and a compact embed so the song can play on the page. The primary
link still opens the Audius profile. If resolve fails, the permalinks remain
and the page says playback could not start. No WaveWarz API is added, and the
page does not fetch remote artwork bitmaps.

A later NFC tag can store this same URL as an NDEF URI record. Version 1 does
not write NFC.

## Integrity and artist control

`createPortableExport(artist, checkpoint)` includes the source, generated
definition, and envelope, source and props SHA-256 commitments.
`parsePortableExport(payload)` validates the supported envelope and checkpoint
fields, checks hashes, regenerates the definition, and rejects disagreement.
Importing a document must not fetch URLs supplied inside it. Bound file size and
handle parser errors in the host UI as the standalone studio does.

`describeProvenance(definition, mode)` regenerates and checks the definition
before exposing hashes, source metadata, aggregate inputs and song-to-band
assignments. `compareCheckpoints(previousExport, nextExport)` validates two
portable files for the same artist and reports source/geometry changes and
observed song/count differences. It does not update a canonical current state.
An absent song in a later leaderboard observation may reflect coverage rather
than a catalog deletion. Material-v1 derives visual form from public battle
statistics; it is not an acoustic fingerprint of the recording.

These hashes detect corruption and bind supplied data to its derivation. A person
can create a self-consistent file containing invented observations. Successful
import therefore proves internal consistency, not that WaveWarz issued the file,
that its timestamps are independently verified, or that the importer controls the
artist. HTTPS source references are attribution, not platform signatures.

The browser definition is `unclaimed-preview`. Compatibility genome and metadata
objects retain historical private-production/private-review vocabulary from the
original mapper; those labels grant no production or publication authority.
Do not turn them into a verified-profile badge. A PNG does not claim an artist,
register a profile, establish recording ownership, or mint anything.

An official save flow belongs in WaveWarz's authenticated application. It must
resolve the signed-in controller to a persistent artist root through the site's
own verified mapping, validate authoritative observations, store immutable
checkpoints, and return its own receipt. Controller recovery, signatures,
revocation, and canonical-current selection remain host/protocol work. No such
write endpoint or account flow is supplied by this studio.

## Versioning and reproducibility

| Contract | Current identifier |
| --- | --- |
| Visual mapping | `wavewarz-roster-to-material-v1/1.0.0` |
| Live battle observation | `wavewarz-live-battle-observation/0` |
| Battle overlay scaffold | `wavewarz-battle-overlay-v0` |
| WavID card payload | `wavid-card/1.0` |
| WavID wave code | `wavid-wave-code/1` |
| Browser definition | `wavid-browser-definition/1.0.0` |
| Portable envelope | `wavid-browser-export/1.0` |
| Genome | `wavid-artist-genome/1.0.0` |
| Anatomy inspection encoding | `artistos-wavid-anatomy-encoding/1.0` |

The studio release number is separate from the mapping version. Interface polish
must not rewrite seed strings, canonical ordering, formulas or prior checkpoint
bytes. Always pass a frozen `checkedAt`; omitting it creates a current timestamp
and consequently a different source commitment. Archive the original portable
file and retain the matching core/renderer release for reproduction.

The portable definition remains independent of any rendered image. The identity
kit adds a PNG and a separate `wavid-browser-artifact/1.0` receipt, binding the
PNG's byte digest, dimensions and frame to the source, props, material and
portable-envelope hashes. It records `wavid-browser-svg` renderer version
`0.2.0`. The receipt is unsigned: its digest supports later comparison, not an
artist or platform authenticity claim. The studio creates a standard ZIP using
store mode, with no compression dependency.

For a production archive, also record the source commit and browser/render
environment alongside the portable file and receipt. Those are host archive
metadata, not extra fields accepted by the strict portable parser. A standalone
PNG cannot carry all the identity kit's contextual evidence by itself.

Tests preserve original props, material/genome hashes and complete geometric
paths for four frozen artists. Full trace digests are retained for the reference
runtime; cross-runtime comparisons round only four scalar style fields to 12
decimal places, never paths or identity commitments. Node 22 and Node 26 differ
in some style values by at most 2.22e-16; each matched the original engine exactly
within that runtime. See the renderer README for the measured boundary.
Geometric agreement is distinct from
pixel parity: the browser uses SVG approximations of the original film and
background layers, and browser filter compositing varies. Do not describe a
matching material hash as proof that two PNGs are byte-identical. Current
downloads are browser stills at 1080 or 2160 square. The 2160 still scales
viewport-pixel stroke width and dash length so non-scaling strokes keep the 1080
reference weight. The same rasterizer can save one silent 8 second H.264 loop
at 10, 15, or 30 fps. 30 fps visits every material frame; 15 and 10 fps keep
the 8 seconds by sampling every second or third frame. There is no audio track.
BPM is the visual clock only. The file carries a `wavid-browser-loop/1.0`
provenance box and `productionMaster: false`. The production manifest still
describes an unrendered master (H.264, CRF 14, slow preset, BT.709, 2160,
audio none). Browser pixels and encoder bytes are not that master.

## Deployment boundary

`npm ci --ignore-scripts`, `npm test`, and `npm run build` produce a static `dist/`
site. Vite uses relative asset URLs for a project path such as `/WavID/`; validate
that actual path in the release smoke test. Publish only the generated site and
required notices, never development caches, browser profiles or local exports.
For WaveWarz.info, prefer direct component integration so navigation and any
future artist account flow remain part of the existing site.
