# Release evidence and remaining work

Studio 0.2.0 · reviewed September 13, 2026. This is a developer-review
handoff, not evidence of a live WaveWarz integration or Pages deployment.
The release commit is the commit containing this document; use `git rev-parse HEAD`
when archiving or reporting it.

## Verified release candidate

- [x] All five local test files pass: core, provenance, artifact, frame controller
  and renderer. Tests cover complete portable regeneration, tampering, strict
  inputs, checkpoint comparison, bounded worker requests and ZIP structure.
- [x] Four frozen artists preserve original props/material/genome commitments
  and geometric paths at frames 0, 88 and 239. Reference-runtime raw digests are
  retained; cross-runtime goldens normalize only four scalar style fields to 12
  decimals. Measured Node 22/26 drift is at most 2.22e-16 and each matches the
  original engine within its runtime. Cache replay and input immutability remain
  covered; no production renderer or identity formula changed for this check.
- [x] The release visual-noise helper is separately sourced from public-domain
  Mulberry32 and the documented UTF-16 polynomial. Original RNG and complete
  geometry regressions pass unchanged; pinned sources are retained.
- [x] Production build succeeds. The measured static candidate is about 374 KB
  across 13 files, including the worker, four fixtures, MIT license and notices.
  No model, Remotion runtime, database or generation service is required.
- [x] Real Chromium acceptance passes on the production build at a `/WavID/`
  subpath: search, artist switching, focus view, Arrow/Home/End tab navigation,
  play/pause, imports, tamper rejection, checkpoint comparison and failed-refresh
  preservation.
- [x] Narrow 390px layout has no horizontal overflow; desktop, narrow layout,
  export dialog and an exported still were inspected. This is not real-phone or
  cross-browser performance evidence.
- [x] Actual 1080px PNG and 2160px identity-kit downloads pass. Independently
  hashed PNG bytes from the ZIP match its receipt. Receipt/source/definition/
  envelope commitments agree, and the included identity regenerates.
- [x] Live public refresh returned 92 artist records during acceptance.
  Leaderboard coverage remains bounded, not a complete roster guarantee.
- [x] Worker browser tests cover actual module-worker round trips, identity
  replacement, seeking, cancellation/resumption and frame-to-SVG agreement.
  A local 10ms heartbeat measured 15.3ms p95 during worker rendering versus
  233.7ms for synchronous geometry; this is UI responsiveness, not faster geometry.
- [x] The studio starts paused and stops playback on page hide. The worker
  disposes on hide, identity replacement, disable and unmount.
- [x] Frozen fixtures contain historical public identifiers, song records, URLs
  and a public wallet where supplied; no local absolute source path, bundled
  audio or remote artwork bitmap is included.
- [x] Distribution notices and random-source documentation are emitted and
  accessible under the tested deployment subpath.
- [x] [Integration guidance](INTEGRATION.md) documents reusable components,
  immutable inputs, coverage limits, version boundaries, host-owned auth/storage
  and the difference between integrity, authority, geometry and pixels.

## Publication verification

- [x] The implementation commit `ca408dc` is pushed to the public
  [review branch](https://github.com/0xQuan93/WavID/tree/feat/browser-studio-0.2),
  preserving the existing thesis and main history. Later handoff commits retain
  the same versioned identity grammar.
- [x] A separate source copy in the release repository installs dependencies from
  the lockfile, passes all five test files, and builds the same application assets.
- [x] Inspect staged files and built artifacts for private paths, credentials,
  browser evidence, dependency caches and unrelated source before publication.
- [x] Node 22 and Node 24 clean-checkout install/test/build jobs passed on
  implementation revision `dedfa46`:
  [GitHub CI evidence](https://github.com/0xQuan93/WavID/actions/runs/34747671946).
  Both run all 36 regressions. Final evidence-only documentation commits do not
  change the application assets or identity grammar.

Repository publication does not deploy the site. Pages configuration, domain
changes and WaveWarz integration are deliberately not performed by this branch.

## Pending for official adoption

- [x] Quan selected MIT for the source he owns. Root and studio licenses are
  included; component notices and public-data attribution remain separate.
- [ ] Complete roster/history coverage, stable artist IDs and explicit coverage
  metadata supplied by WaveWarz. Missing songs may be a leaderboard artifact.
- [ ] Replace heuristic public-name associations with the host's verified
  identity/controller mapping for any official save flow.
- [ ] Implement authenticated checkpoint storage, immutable lineage and
  authoritative receipts in WaveWarz's existing application.
- [ ] Establish phone performance on real devices and check an additional
  browser engine. Do not promise 30fps playback from desktop measurements.
- [ ] Artist feedback across varied histories; ensure form and motion stay
  expressive without representing activity as artistic merit.
- [ ] Version any future material/renderer changes or video export capability
  while retaining reproduction of earlier checkpoints.

The studio verifies unsigned file relationships. It does not authenticate artist
control, certify ownership, provide trusted timestamps, mint or publish profiles.
Those boundaries are part of the implementation, not merely this checklist.

## Local export after 0.2.0

- 2160 stills scale non-scaling stroke width and dash length so they keep the
  1080 reference weight. CSS blur and `feGaussianBlur` already follow the viewBox.
- The studio can save a silent browser H.264 loop at 10, 15, or 30 fps.
  Provenance inside the file is `wavid-browser-loop/1.0` and sets
  `productionMaster: false`. The production manifest master (CRF 14, BT.709,
  audio none) is still unrendered. The loop has no audio track.
- Play preview uses an anchored 30 fps clock. The worker may still skip frames
  in the preview. The downloaded loop does not.
- A delayed dual-WavID battle strip can poll `battles?live=true` in the browser
  at least every 30 seconds. It observes; it does not rewrite material-v1.
- An eligible artist can export a WavID card. The artwork carries
  `wavid-wave-code/1` and resolves to `wavid-card/1.0`
  (`https://wavewarz.info/wavid/card/<handle>` by default). The card face has
  no QR square. The card page links to `https://audius.co/<handle>` only when
  that handle is present, and can play public Audius songs from the observation.
  The export reuses the portable definition and does not change material-v1.
- `CardResolve` accepts optional `hostStreamEquivalent` for the Spotify stream
  strip. The standalone demo leaves it empty (`Host-supplied`). The helper does
  not invent a count from the public observation.
- `checkpointForArtist` assembles a frozen checkpoint for card, battle, and
  studio previews. Hosts that pass only `artist` must also pass `checkpoint`
  (or a roster with `checkedAt`). The helper never invents observation time.
  CardResolve public/fixture loads abort after 20 seconds.
- Studio Vite is pinned at **8.2.6** (Rolldown ≥ 1.2.18) so LAN
  `vite --host` card demos are not exposed to CVE-2026-140097. Default
  `npm run dev` / `preview` remain bound to `127.0.0.1`.
