# WavID Browser Studio 0.2

History leaves form. A browser instrument for turning an artist's recorded
WaveWarz history into an inspectable, reproducible visual identity.

Select an artist, explore the form, compare checkpoints, and take the artwork
home with its evidence. Everything is generated on the visitor's device; there
is no generation service, model download, database or account requirement.

This is a developer preview of the [WavID thesis](https://wavewarz.info/wavid),
not a complete identity protocol. It is not yet installed on WaveWarz.info.

## Run

Use Node.js 22.12 or newer (Node 24 LTS recommended).

```sh
npm ci --ignore-scripts
npm run dev
```

Open `http://127.0.0.1:18990/`. To inspect the distributable site:

```sh
npm test
npm run build
npm run preview
```

Stop the dev server before previewing, or use `npm run preview -- --port 18991`.
`npm run dev` and `npm run preview` bind to `127.0.0.1`. If you expose Vite with
`--host` for a LAN card kit, stay on Vite **8.2.6+** (see the integration guide);
earlier 8.2.x builds are vulnerable when the dev server is network-reachable.
Serve over HTTP locally or HTTPS when hosted; opening `index.html` directly from
disk is unsupported. Relative build assets support paths such as `/WavID/`.
Only `dist/` needs static hosting. There are no external fonts, analytics, or remote
model calls. Runtime packages are React, plus `qrcode` and `jsQR` as a legacy
card-QR fallback. The card face itself is drawn by the studio. Development dependencies occupy
about 43 MB on the initial Linux installation.

## Explore and export

- Four frozen public observations open immediately without the live API:
  OxQuan, GodclouD, frameworkfortune and BetterCallZaal.
- Search or filter the collection; explicitly load the current WaveWarz public
  leaderboards when wanted. A failed refresh leaves the current collection intact.
- While the tab is visible, a delayed battle strip polls the public live-battle
  feed at least every 30 seconds. It can show two material-v1 forms from the
  roster snapshot already loaded, plus the last observation's timer, pools,
  and factors. The label says the check is delayed. It does not open a
  websocket, fetch battle artwork, or change material-v1. Sides resolve only
  from Audius track links. If a winner is recorded, refresh the roster
  snapshot yourself; the current snapshot stays until that load finishes.
- The material-v1 form opens paused at frame 88. Play, scrub its eight-second
  timeline, or use focus view. Play follows a 30 fps clock anchored to that
  loop. The picture can skip frames when geometry is slower than the clock;
  pause stays on the frame that is actually on screen. Geometry runs in a
  bounded browser worker so controls remain responsive. Playback stops when
  the page hides.
- **Form** explains anatomy and song bands. **History** inspects recorded songs
  and compares held/imported checkpoints for the same artist. **Proof** exposes
  the source → rules → form relationship and copyable fingerprints.
- **Download still** saves the displayed frame. **Save definition** preserves
  the reproducible checkpoint; importing it verifies the entire file and
  regenerates its definition before accepting it.
- **Create identity kit** packages a 1080 or 2160 square PNG, portable definition,
  and unsigned receipt in one ZIP. The receipt hashes the exact square PNG and
  records its source, definition, material, renderer version and displayed frame.
  2160 stills keep the 1080 reference stroke weight and dash pitch. When the
  artist can birth a card, the kit also includes `card.png`: the portrait face
  with `wavid-wave-code/1` woven for that Audius handle. There is no QR square.
- **Print WavID card** downloads a portrait PNG of the frame on screen with the
  wave-code ring composited on the artwork, the portable definition, and a short
  readme. There is no QR square. The ring resolves to
  `https://wavewarz.info/wavid/card/<audiusHandle>`. The card page links to
  `https://audius.co/<handle>` and can play that artist’s public Audius songs.
  An artist with no Audius handle, or a handle longer than 30 characters, gets
  an empty state and no profile URL. The hash-link option changes only the text
  URL in the kit.
- **Scan a WavID card** opens `#/wavid/scan`. Point the camera at the artwork,
  or choose a photo of it. The page decodes the wave code where the browser
  allows a camera (HTTPS or localhost) and accepts a pasted card link otherwise.
  A recognized card goes to `#/wavid/card/<handle>`. An older QR of that same
  URL still works as a fallback. It is not printed on the card.
- **Download silent loop**, in that same dialog, saves an 8 second H.264 file
  at 1080 or 2160 and 10, 15, or 30 fps. 30 fps visits every material frame.
  15 fps keeps poster frame 88. 10 fps does not. There is no audio track.
  Preview skipping does not apply: the file waits for each sampled frame.
  Keep the tab visible while it encodes. This is a browser recording, not the
  unrendered production master.

Collections and comparison baselines live only in the current browser tab.
Downloads are the persistence mechanism; keep the original JSON to reproduce
the checkpoint. No upload, profile registration, minting or account claim occurs.

## What provenance means here

The source observation, deterministic visual rules and generated anatomy can be
checked against one another. A valid hash does **not** authenticate the history,
its timestamp, the artist's controller, or platform approval. Anyone can supply
a self-consistent observation. The UI and files retain that unsigned status.

The live source is capped leaderboards, not a complete roster or career archive.
Missing songs can reflect coverage, not deletion. Material-v1 maps public battle
statistics into visual form; it does not fingerprint the recording's audio.
Activity is history, not a measure of artistic worth.

## WaveWarz developer handoff

Start with [INTEGRATION.md](docs/INTEGRATION.md), then review the
[release evidence and remaining work](docs/RELEASE-CHECKLIST.md).

- `src/core/`: dependency-free normalization, strict validation, versioned
  derivation, portable integrity checks and checkpoint comparison.
- `src/renderer/`: original material-v1 geometry, explicit-frame SVG rendering
  and optional off-main-thread preparation.
- `src/studio/WavIdStudio.jsx`: reusable studio with injectable initial roster,
  refresh loader and definition observer. Styles are scoped to its root.
- `src/main.jsx`: standalone mount; replace this with the host's client route.

The core, renderer and interface remain separate modules inside one application.
WaveWarz can integrate them into its existing site; GitHub Pages is an optional
static demo, not a required second backend. Authenticated profile saves,
authoritative receipts and durable lineage belong to WaveWarz's existing account
and storage systems.

Four original fixtures lock props, material/genome hashes and full geometric
trace digests. Interface polish does not change that grammar. SVG film/background
adaptations and browser rasterization are not claimed pixel-identical to the
original video renderer. See [renderer evidence](src/renderer/README.md).

## Verification

`npm test` runs core, provenance, artifact, card-link, frame-controller, silent-loop,
battle-observation and complete-renderer regressions without browser automation
dependencies. `npm run build` emits the
standalone site, worker, frozen examples and retained distribution notices.

For real-browser acceptance, start an isolated Chromium debug session on port
19223, then point the runner at a served build:

```sh
STUDIO_URL=http://127.0.0.1:18990/ node tests/browser-smoke.mjs
# Optional read-only live API acceptance:
STUDIO_LIVE_CHECK=1 node tests/browser-smoke.mjs
```

The runner writes screenshots/download evidence outside the source tree to
`/tmp/wavid-studio-acceptance/`; use a fresh `STUDIO_ARTIFACTS` directory per run.
It exercises real artwork, navigation, exports, import integrity, failure
preservation and narrow-screen layout. The independent worker/browser probe is
documented in [the renderer README](src/renderer/README.md). Narrow desktop
emulation is not a physical-phone performance test.

Silent-loop bytes need a Chromium build with WebCodecs. From the identity kit
dialog, choose 10 fps for the shorter encode (80 frames). The saved MP4 should
play for 8 seconds with no audio track. `node --test tests/loop-export.test.mjs`
checks the clock, the sample grid, and the video-only container without a browser.

## Source and adoption terms

The studio source owned by OxQuan is available under the [MIT License](LICENSE).
Preserve the license and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), including
the separately attributed visual-noise sources and retained historical notices.
This does not relicense third-party components or grant rights to referenced
songs, artist names or artwork. Official platform integration still requires the
account, coverage and storage work described in the handoff.
