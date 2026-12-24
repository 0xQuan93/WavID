import React, { Component, useEffect, useRef, useState, useMemo, useId } from 'react';
import { checkpointForArtist, generateDefinition, createPortableExport, parsePortableExport, describeProvenance, compareCheckpoints } from '../core/index.mjs';
import { WavIdRenderer, usePreparedWavIdFrame } from '../renderer';
import { Icon } from './icons';
import { rasterize, createZip, createArtifactReceipt, downloadFile as download, filenameFor as slug } from './files.mjs';
import { previewFrameAt } from './playback.mjs';
import { planSilentLoop } from './loop-plan.mjs';
import { encodeSilentLoop } from './encode-loop.mjs';
import { loadFrozenRoster, fetchPublicRoster } from './roster.mjs';
import { BattlePanel } from '../battle/BattlePanel.jsx';
import { chooseRefreshFocus } from '../battle/observe.mjs';
import { cardFaceForArtist, cardKitReadme } from '../card/face.mjs';
import { DEFAULT_PUBLIC_BASE_URL, isLocalDemoOrigin } from '../card/payload.mjs';
import { renderCardPng } from '../card/render-card.mjs';

const shortHash = (value = '') => `${String(value).slice(0, 12)}…${String(value).slice(-8)}`;
const number = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(value) || 0);
const nameOf = (artist) => artist?.displayName || artist?.identity?.audiusHandle || 'Unknown artist';
const prettyDate = (value) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'Frozen checkpoint';

function Mark({small = false}) {
  return <svg className={small ? 'mark small' : 'mark'} viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M3 21h6l4-13 7 25 6-23 4 11h7" stroke="currentColor" strokeWidth="1.7"/><circle cx="20" cy="20" r="18" stroke="currentColor" opacity=".3"/></svg>;
}

class RenderBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() { return this.state.error ? <div className="render-error">This preview could not be drawn. Select another artist or reload the studio.<small>{this.state.error.message}</small></div> : this.props.children; }
}

export function WavIdStudio({ initialRoster = null, fixtureBaseUrl = './fixtures/', loadRoster, onDefinition, cardPublicBaseUrl = DEFAULT_PUBLIC_BASE_URL, onOpenScan } = {}) {
  const [roster, setRoster] = useState(initialRoster);
  const [selectedKey, setSelectedKey] = useState(initialRoster?.artists?.find(a=>a.eligibility?.canBirth)?.artistKey || '');
  const [query, setQuery] = useState('');
  const [generation, setGeneration] = useState(null);
  const [tab, setTab] = useState('anatomy');
  const [frame, setFrame] = useState(88);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(initialRoster ? '' : 'Loading frozen collection…');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [sourceMode, setSourceMode] = useState(initialRoster ? 'provided' : 'frozen');
  const [focus, setFocus] = useState(false);
  const [baseline, setBaseline] = useState(null);
  const [exportSize, setExportSize] = useState(1080);
  const [loopFps, setLoopFps] = useState(15);
  const [exportingLoop, setExportingLoop] = useState(false);
  const [cardBaseInput, setCardBaseInput] = useState(cardPublicBaseUrl || DEFAULT_PUBLIC_BASE_URL);
  const [cardStudioLink, setCardStudioLink] = useState(false);
  const [readyOnly, setReadyOnly] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(0);
  const [now, setNow] = useState(Date.now());
  const dialogRef = useRef(null);
  const cardDialogRef = useRef(null);
  const rootRef = useRef(null);
  const fetchRef = useRef(null);
  const instanceId = useId();
  const onDefinitionRef = useRef(onDefinition); onDefinitionRef.current = onDefinition;
  const svgRef = useRef(null);
  const fileRef = useRef(null);
  const requestSequence = useRef(0);
  const frameRef = useRef(88);
  const exportAbort = useRef(null);
  const liveRef = useRef({});
  const mounted = useRef(true);
  frameRef.current = frame;
  const artists = roster?.artists || [];
  const artist = artists.find((entry) => entry.artistKey === selectedKey);
  // Never pair a newly selected artist with the previous observation's form.
  const definition = generation?.artist === artist && generation?.roster === roster ? generation.value : null;
  const filtered = artists.filter((entry) => (!readyOnly || entry.eligibility?.canBirth) && `${nameOf(entry)} ${entry.identity?.audiusHandle || ''}`.toLowerCase().includes(query.toLowerCase()));
  const anatomy = definition?.props?.anatomy;
  const stats = artist?.quickBattle || {};
  const rankedSongs = definition ? [...artist.songs].sort((a, b) => b.totalVolumeSol - a.totalVolumeSol || a.musicLink.localeCompare(b.musicLink)) : [];
  const checkpoint = useMemo(() => checkpointForArtist(roster, artist), [roster, artist]);

  const {prepared, busy:renderBusy, error:renderError} = usePreparedWavIdFrame(definition?.props, frame);
  liveRef.current = {prepared, renderBusy, definition};
  const visibleFrame = prepared?.frame ?? 88;
  const evidence = useMemo(() => {if (!definition) return null;try {return describeProvenance(definition,sourceMode);} catch {return null;}}, [definition,sourceMode]);
  const comparison = useMemo(() => {if(!baseline || !definition || !checkpoint || baseline.artist.artistKey !== artist?.artistKey) return null;try{return compareCheckpoints(baseline,createPortableExport(artist,checkpoint));}catch{return null;}},[baseline,definition,artist,checkpoint,roster]);
  const cardSpec = useMemo(() => cardFaceForArtist(artist, { publicBaseUrl: cardBaseInput, studioHash: cardStudioLink }), [artist, cardBaseInput, cardStudioLink]);
  useEffect(() => { setCardBaseInput(cardPublicBaseUrl || DEFAULT_PUBLIC_BASE_URL); }, [cardPublicBaseUrl]);
  const cooldown = Math.max(0,30-Math.floor((now-lastRefresh)/1000));
  useEffect(()=>{if(!lastRefresh||!cooldown)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[lastRefresh,cooldown]);
  useEffect(() => () => { mounted.current = false; exportAbort.current?.abort(); fetchRef.current?.abort(); }, []);
  useEffect(()=>{const escape=e=>{if(e.key==='Escape')setFocus(false);};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[]);
  useEffect(() => {
    if (initialRoster) return;
    let disposed = false;
    const controller = new AbortController();
    loadFrozenRoster(fixtureBaseUrl, controller.signal).then((data) => {
      if (disposed) return;
      setRoster(data);
      setSelectedKey(data.artists.find((entry) => /0xquan/i.test(nameOf(entry)))?.artistKey || data.artists[0]?.artistKey || '');
      setBusy('');
    }).catch((err) => { if (!disposed) {setError(err.message);setBusy('');} });
    return () => { disposed = true; controller.abort(); };
  }, [initialRoster,fixtureBaseUrl]);

  useEffect(() => {
    if (!artist) return;
    const sequence = ++requestSequence.current;
    setError(''); setGeneration(null); setPlaying(false); setFrame(88);
    if (!checkpoint) {
      setError('Could not generate this identity: this roster snapshot has no frozen observation time.');
      return;
    }
    Promise.resolve().then(() => generateDefinition(artist, checkpoint)).then((result) => {
      if (sequence === requestSequence.current) {setGeneration({artist,roster,value:result});onDefinitionRef.current?.(result);}
    }).catch((err) => { if (sequence === requestSequence.current) setError(`Could not generate this identity: ${err.message}`); });
  }, [artist, roster, checkpoint]);

  useEffect(() => {
    if (!playing) return;
    const startFrame = frameRef.current;
    const start = performance.now();
    let timer = 0;
    const tick = () => {
      // The rAF timestamp can precede performance.now() captured in this effect.
      // A negative elapsed time must not abort the clock.
      const next = previewFrameAt({startFrame, elapsedMs: Math.max(0, performance.now() - start)});
      setFrame((current) => current === next ? current : next);
      timer = requestAnimationFrame(tick);
    };
    timer = requestAnimationFrame(tick);
    const stop = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', stop);
    return () => {cancelAnimationFrame(timer);document.removeEventListener('visibilitychange', stop);};
  }, [playing]);

  async function refreshRoster(request) {
    if (busy || cooldown) return;
    const focusArtistKey = request && typeof request.focusArtistKey === 'string' ? request.focusArtistKey : null;
    setBusy('Reading WaveWarz…'); setError(''); setNotice('');
    try {
      const controller = new AbortController(); fetchRef.current = controller;
      const timeout = setTimeout(() => controller.abort(), 20000);
      let data;
      try { data = await (loadRoster || fetchPublicRoster)({signal:controller.signal}); }
      finally { clearTimeout(timeout); }
      if (!data.artists?.some((entry) => entry.eligibility.canBirth)) throw new Error('No eligible artists were found in these leaderboard records.');
      const focusArtist = focusArtistKey ? artists.find((entry) => entry.artistKey === focusArtistKey && entry.eligibility?.canBirth) : null;
      if (focusArtist) {
        const held = checkpointForArtist(roster, focusArtist);
        if (held) {
          try { setBaseline(createPortableExport(focusArtist, held)); } catch { /* comparison stays unavailable if this snapshot cannot export */ }
        }
      } else if (!focusArtistKey && definition && checkpoint) setBaseline(createPortableExport(artist, checkpoint));
      setLastRefresh(Date.now());setNow(Date.now());
      setRoster(data); setSourceMode('live'); setQuery('');
      setSelectedKey((current) => chooseRefreshFocus(data.artists, { currentKey: current, focusArtistKey }));
      setNotice('Public leaderboard snapshot loaded. Coverage is limited to the returned records; this is not a complete history archive.');
    } catch (err) { setError(err.name === 'AbortError' ? 'WaveWarz took too long to respond. Your current collection is still available.' : err.message); }
    finally { setBusy(''); }
  }

  async function importDefinition(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (busy) return;
    setError(''); setNotice('');
    try {
      if (file.size > 2_000_000) throw new Error('Choose a WavID definition smaller than 2 MB.');
      const imported = parsePortableExport(JSON.parse(await file.text()));
      if(definition && artist.artistKey===imported.artist.artistKey) setBaseline(createPortableExport(artist,checkpoint));
      setRoster({ artists: [imported.artist], checkedAt: imported.checkpoint.checkedAt, sources: imported.checkpoint.sources, snapshotSha256: imported.checkpoint.rosterSnapshotSha256, checkpoints: { [imported.artist.artistKey]: imported.checkpoint } });
      setSelectedKey(imported.artist.artistKey); setSourceMode('imported'); setQuery('');
      setNotice('Definition reproduced successfully. Fingerprint integrity does not verify the supplied history with WaveWarz.');
    } catch (err) { setError(`Import failed: ${err.message}`); }
  }

  function exportDefinition() {
    if (!definition) return;
    try {
      const payload = createPortableExport(artist, checkpoint);
      download(new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' }), `${slug(nameOf(artist))}-wavid.json`);
      setNotice('Definition downloaded. Keep this file to reproduce this checkpoint.');
    } catch (err) {setError(`Could not save definition: ${err.message}`);}
  }

  async function exportPng(kit = false) {
    if (!svgRef.current || !prepared || busy) return;
    const capturedFrame=Number(svgRef.current.dataset.frame);
    setPlaying(false); setFrame(capturedFrame); setError(''); setBusy(kit?'Assembling your identity kit…':'Preparing your still…');
    dialogRef.current?.close();
    try {
      const portable=createPortableExport(artist,checkpoint);
      if(svgRef.current.dataset.fingerprint!==portable.definition.props.anatomy.fingerprint)throw new Error('Wait for this artist’s preview to finish preparing.');
      const png=await rasterize(svgRef.current,exportSize);
      const filename=`${slug(nameOf(artist))}-wavid-frame-${capturedFrame}.png`;
      if(kit) {
        const receipt=await createArtifactReceipt({png,portable,frame:capturedFrame,size:exportSize,filename});
        const readme = [
          'WavID identity kit',
          '',
          'The square artwork is bound to identity.json by receipt.json. These unsigned SHA-256 commitments establish file integrity, not artist ownership or platform approval. Import identity.json into WavID Studio to reproduce this checkpoint. Browser rasterization can differ by device; the receipt hashes this exact PNG.',
          '',
        ];
        const entries = [
          {name:filename,data:png},
          {name:'identity.json',data:JSON.stringify(portable,null,2)+'\n'},
          {name:'receipt.json',data:JSON.stringify(receipt,null,2)+'\n'},
        ];
        if (cardSpec.ok) {
          const cardPng = await renderCardPng({ svg: svgRef.current, spec: cardSpec });
          entries.push({ name: 'card.png', data: cardPng });
          readme.push(
            'card.png is the printable WavID card. The artwork weaves wavid-wave-code/1 for this artist’s Audius handle. There is no QR square.',
            cardSpec.payload,
            cardSpec.audiusUrl,
            '',
          );
        }
        readme.push('WavID by OxQuan — https://github.com/0xQuan93/WavID', '');
        entries.push({ name: 'READ-ME.txt', data: readme.join('\n') });
        const archive=await createZip(entries);
        download(archive,`${slug(nameOf(artist))}-wavid-kit.zip`);
        setNotice('Identity kit downloaded: artwork, source definition and exact-artifact receipt.');
      } else {download(png,filename);setNotice(`${exportSize} × ${exportSize} still downloaded from the displayed frame.`);}
    } catch(err) {setError(err.message);} finally {setBusy('');}
  }
  async function exportLoop() {
    if (!definition || !svgRef.current || busy) return;
    const sampleFps = loopFps;
    const size = exportSize;
    const sequence = requestSequence.current;
    const restoreFrame = Number(svgRef.current.dataset.frame);
    let plan;
    try { plan = planSilentLoop({sampleFps}); }
    catch (err) { setError(err.message); return; }
    const controller = new AbortController();
    exportAbort.current = controller;
    setPlaying(false); setExportingLoop(true); setError(''); setNotice('');
    setBusy(`Encoding silent loop · 0 / ${plan.frameCount} · ${sampleFps} fps · no audio`);
    dialogRef.current?.close();
    try {
      const portable = createPortableExport(artist, checkpoint);
      const blob = await encodeSilentLoop({
        plan, size, signal: controller.signal,
        onProgress({done, total, phase}) {
          setBusy(phase === 'finish' ? `Finishing ${size} silent loop…` : `Encoding silent loop · ${done} / ${total} · ${sampleFps} fps · no audio`);
        },
        async renderFrame(frameNumber) {
          setFrame(frameNumber);
          const started = performance.now();
          while (performance.now() - started < 30000) {
            if (controller.signal.aborted) throw new Error('Loop export cancelled.');
            if (document.hidden) throw new Error('Loop export needs this tab to stay visible.');
            if (requestSequence.current !== sequence) throw new Error('Loop export stopped because the artist changed.');
            const svg = svgRef.current;
            const live = liveRef.current;
            const fingerprint = live.definition?.props?.anatomy?.fingerprint;
            if (svg && Number(svg.dataset.frame) === frameNumber && svg.dataset.fingerprint === fingerprint && live.prepared?.frame === frameNumber && !live.renderBusy) return svg;
            await new Promise((resolve) => setTimeout(resolve, 40));
          }
          throw new Error(`Frame ${frameNumber} did not finish preparing.`);
        },
        userData: {
          schema: 'wavid-browser-loop/1.0', audio: 'none', timelineFps: plan.timelineFps, sampleFps: plan.sampleFps,
          frameCount: plan.frameCount, step: plan.step, width: size, height: size, durationSeconds: plan.durationSeconds,
          mapping: 'wavewarz-roster-to-material-v1/1.0.0', renderer: {id: 'wavid-browser-svg', version: '0.2.0'},
          encoder: 'webcodecs-avc', productionMaster: false,
          checkpoint: {sourceSha256: portable.sourceSha256, propsSha256: portable.definitionSha256, materialSha256: portable.definition.props.anatomy.fingerprint},
          claims: {signatureVerified: false, artistControlProven: false, audioSynced: false},
        },
      });
      download(blob, `${slug(nameOf(artist))}-wavid-loop-${size}-${sampleFps}fps.mp4`);
      setNotice(`Silent ${sampleFps} fps loop downloaded (${plan.frameCount} material frames, 8.00s, no audio).`);
    } catch (err) {
      if (err.message === 'Loop export cancelled.') setNotice('Loop export cancelled.');
      else setError(err.message || 'Loop export failed.');
    } finally {
      exportAbort.current = null;
      if (mounted.current) {
        setExportingLoop(false); setBusy('');
        if (requestSequence.current === sequence && Number.isInteger(restoreFrame)) setFrame(restoreFrame);
      }
    }
  }
  function toggleStudioLink(event) {
    const on = event.target.checked;
    setCardStudioLink(on);
    const current = cardBaseInput.trim().replace(/\/$/, '');
    const published = String(cardPublicBaseUrl || DEFAULT_PUBLIC_BASE_URL).trim().replace(/\/$/, '');
    if (on && (current === DEFAULT_PUBLIC_BASE_URL || current === published)) setCardBaseInput(window.location.origin);
    else if (!on && isLocalDemoOrigin(cardBaseInput)) setCardBaseInput(cardPublicBaseUrl || DEFAULT_PUBLIC_BASE_URL);
  }

  async function exportCard() {
    if (!svgRef.current || !prepared || busy || !cardSpec.ok) return;
    const capturedFrame = Number(svgRef.current.dataset.frame);
    setPlaying(false); setFrame(capturedFrame); setError(''); setBusy('Assembling the WavID card…');
    cardDialogRef.current?.close();
    try {
      const portable = createPortableExport(artist, checkpoint);
      if (svgRef.current.dataset.fingerprint !== portable.definition.props.anatomy.fingerprint) throw new Error('Wait for this artist’s preview to finish preparing.');
      const png = await renderCardPng({ svg: svgRef.current, spec: cardSpec });
      const archive = await createZip([
        { name: 'card.png', data: png },
        { name: 'card-link.txt', data: `${cardSpec.payload}\n` },
        { name: 'identity.json', data: JSON.stringify(portable, null, 2) + '\n' },
        { name: 'READ-ME.txt', data: cardKitReadme(cardSpec) },
      ]);
      download(archive, `${slug(nameOf(artist))}-wavid-card.zip`);
      setNotice(`Card kit downloaded. The artwork opens ${cardSpec.payload}`);
    } catch (err) { setError(err.message || 'Card export failed.'); }
    finally { setBusy(''); }
  }

  async function copyHash(value) {try{await navigator.clipboard.writeText(value);setNotice('Fingerprint copied.');}catch{setNotice(value);}}
  function rememberCheckpoint(){try{setBaseline(createPortableExport(artist,checkpoint));setNotice('Checkpoint held in this tab. Load fresh history or import another checkpoint for this artist to compare.');}catch(err){setError(err.message);}}
  function togglePlayback(){if(playing){setPlaying(false);setFrame(visibleFrame);}else{setFrame(visibleFrame);setPlaying(true);}}
  function tabKeys(event){if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const values=['anatomy','history','source'];const next=event.key==='Home'?0:event.key==='End'?2:(values.indexOf(tab)+(event.key==='ArrowRight'?1:2))%3;setTab(values[next]);rootRef.current.querySelector(`[data-tab="${values[next]}"]`)?.focus();}

  return <div className="wavid-studio studio" data-focus={focus} ref={rootRef}>
    <a className="skip-link" href={`#workspace-${instanceId}`}>Skip to the waveform</a>
    <header className="topbar">
      <a className="brand" href="./" aria-label="WavID studio home"><Mark/><span>WavID<span className="brand-caption">HISTORY LEAVES FORM</span></span></a>
      <div className="top-context"><span className="status-dot"/>THE PROVENANCE INSTRUMENT <span className="version">STUDIO 0.2</span></div>
      <a className="text-link" href="https://wavewarz.info/wavid" target="_blank" rel="noreferrer">The WavID thesis <span>↗</span></a>
    </header>
    <aside className="roster-panel">
      <div className="panel-heading"><span className="eyebrow">01 / ARTISTS</span><span className="count">{artists.length.toString().padStart(2, '0')}</span></div>
      <h1>History,<br/><em>taking form.</em></h1>
      <p className="intro">An artist’s living signature. Drawn from the history they leave.</p>
      {onOpenScan
        ? <button type="button" className="subtle-button scan-entry" onClick={onOpenScan}>Scan a WavID card</button>
        : <a className="subtle-button scan-entry" href="#/wavid/scan">Scan a WavID card</a>}
      <label className="search"><span aria-hidden="true">⌕</span><input aria-label="Find an artist" placeholder="Find an artist…" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
      <div className="roster-filters"><button aria-pressed={!readyOnly} onClick={()=>setReadyOnly(false)}>All artists <span>{artists.length}</span></button><button aria-pressed={readyOnly} onClick={()=>setReadyOnly(true)}>Ready <span>{artists.filter(a=>a.eligibility?.canBirth).length}</span></button></div>
      <div className="collection-label"><span>{sourceMode === 'live' ? 'WAVEWARZ SNAPSHOT' : sourceMode === 'imported' ? 'IMPORTED CHECKPOINT' : sourceMode === 'provided' ? 'HOST CHECKPOINT' : 'FROZEN COLLECTION'}</span><span>↓</span></div>
      <div className="artist-list" aria-label="Artist collection">
        {filtered.map((entry, index) => <button key={entry.artistKey} className={`artist-row ${selectedKey === entry.artistKey ? 'selected' : ''}`} title={entry.eligibility?.canBirth ? nameOf(entry) : entry.eligibility?.reason} onClick={() => {setSelectedKey(entry.artistKey);setNotice('');}} aria-pressed={selectedKey === entry.artistKey}>
          <span className="artist-number">{String(index + 1).padStart(2, '0')}</span><span className="artist-identity"><strong>{nameOf(entry)}</strong><small>{entry.eligibility?.canBirth ? `${number(entry.quickBattle?.indexedSongs)} songs · ${number(entry.quickBattle?.battles)} battles` : 'Needs a reconciled song identity'}</small></span><span className="artist-arrow">{entry.eligibility?.canBirth ? '↗' : '○'}</span>
        </button>)}
        {!filtered.length && <p className="empty">{busy || 'No artists match your search.'}</p>}
      </div>
      <div className="roster-bottom"><button className="outline-button" disabled={!!busy || cooldown>0} onClick={refreshRoster}><Icon name="refresh" size={15}/>{cooldown>0?`Refresh in ${cooldown}s`:'Load WaveWarz roster'}</button><p>Reads public leaderboard data.<br/>Your current view stays here until it loads.</p><button className="subtle-button" disabled={!!busy} onClick={() => fileRef.current.click()}>↥ Import a saved definition</button><input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importDefinition}/></div>
    </aside>
    <main className="workspace" id={`workspace-${instanceId}`} tabIndex={-1}>
      <div className="workspace-heading"><div><span className="eyebrow">02 / THE LIVING SIGNATURE</span><h2>{artist ? nameOf(artist) : 'Opening the studio'}<span className="heading-dot">.</span></h2></div><div className="checkpoint"><span className="eyebrow">{sourceMode === 'live' ? 'OBSERVED' : 'CHECKPOINT'}</span><span>{prettyDate(checkpoint?.checkedAt)}</span></div></div>
      <div className="feedback" aria-live="polite">{busy && <p className="busy">{busy}{exportingLoop && <button type="button" className="cancel-export" onClick={() => exportAbort.current?.abort()}>Cancel</button>}</p>}{(error||renderError) && <p className="error" role="alert">{error||renderError?.message||String(renderError)}</p>}{notice && <p className="notice">{notice}</p>}</div>
      <BattlePanel roster={roster} refreshDisabled={!!busy || cooldown>0} refreshCooldown={cooldown} onRefreshRoster={(plan) => refreshRoster(plan?.artistKey ? { focusArtistKey: plan.artistKey } : {})} />
      <div className="instrument-layout">
        <section className="preview-panel" aria-label="WavID preview">
          <div className="chamber-label"><span><i/> {playing ? 'IN MOTION' : 'STILL / FRAME ' + String(visibleFrame).padStart(3, '0')}</span><span>MATERIAL 01</span><button className="icon-button focus-button" onClick={()=>setFocus(!focus)} aria-label={focus?'Exit focus view':'Enter focus view'}><Icon name={focus?'close':'focus'} size={16}/></button></div>
          <div className="preview-stage">
            <span className="corner tl"/><span className="corner tr"/><span className="corner bl"/><span className="corner br"/>
            {prepared ? <RenderBoundary key={selectedKey}><WavIdRenderer props={prepared.props} frame={prepared.frame} preparedFrame={prepared} ref={svgRef} style={{height:'100%'}} title={`${nameOf(artist)} — WavID material-v1`}/></RenderBoundary> : <div className="preview-placeholder"><Mark/><p>{error ? 'Preview unavailable' : 'Tracing the form…'}</p></div>}
          </div>
          <div className="chamber-foot"><span>QUANTUM QUIL <b>×</b> WAVEWARZ</span><span>{anatomy?.body?.family || '—'} / {definition?.props?.accent || '—'}</span></div>
          <div className="transport"><button className="play-button" onClick={togglePlayback} disabled={!prepared || !!busy} aria-label={playing ? 'Pause animation' : 'Play animation'}><Icon name={playing?'pause':'play'} size={16}/></button><input type="range" aria-label="Animation frame" min="0" max="239" value={playing ? visibleFrame : frame} disabled={!definition || !!busy} onChange={(event) => {setPlaying(false);setFrame(Number(event.target.value));}}/><span className="timecode">{(visibleFrame / 30).toFixed(2)} <span>/ 8.00s</span></span></div>
          <div className="preview-status"><span>{renderBusy?'Preparing the next frame':'Computed in your browser'}</span><span>120 BPM visual clock · 16 beats · no audio</span></div>
        </section>
        <aside className="inspector">
          <div className="inspector-top"><span className="eyebrow">A FORM WITH A HISTORY</span><h3>Every trace<br/>has a source.</h3><p>The form is expressive.<br/>Its relationship to history is inspectable.</p></div>
          <div className="tabs" role="tablist" aria-label="WavID details" onKeyDown={tabKeys}>{['anatomy', 'history', 'source'].map((value) => <button id={`tab-${instanceId}-${value}`} data-tab={value} key={value} role="tab" aria-selected={tab === value} aria-controls={`details-${instanceId}`} tabIndex={tab===value?0:-1} onClick={() => setTab(value)}>{value === 'anatomy' ? 'Form' : value === 'history' ? 'History' : 'Proof'}</button>)}</div>
          <div className="details" id={`details-${instanceId}`} role="tabpanel" aria-labelledby={`tab-${instanceId}-${tab}`}>

            {tab === 'anatomy' ? <>
              <div className="anatomy-row"><span className="anatomy-symbol">◎</span><div><strong>{anatomy?.body?.family || '—'} body</strong><p>The artist’s identity seeds the silhouette.</p></div></div>
              <div className="anatomy-row"><span className="anatomy-symbol">≋</span><div><strong>{anatomy?.bands?.length ?? '—'} song bands</strong><p>Indexed songs shape the internal traces.</p></div></div>
              <div className="anatomy-row"><span className="anatomy-symbol">∴</span><div><strong>{anatomy?.nodes?.length ?? '—'} nodes · {anatomy?.cavities?.length ?? '—'} cavities</strong><p>Battle activity and catalog shape the field.</p></div></div>
              <div className="palette"><span className="eyebrow">IDENTITY PALETTE</span><div>{['accent', 'secondary', 'highlight', 'background'].map((key) => <span key={key} title={`${key}: ${definition?.props?.[key]}`} style={{ background: definition?.props?.[key] || '#18211f' }}/>)}</div></div>
              <p className="interpretation">Activity is history, not a measure of artistic worth.</p>
              <details className="song-ledger"><summary>Inspect the song bands <span>+</span></summary><div>{anatomy?.bands?.map((band, index) => {
                const song = rankedSongs[index % rankedSongs.length];
                return <article key={index}><span className="eyebrow">BAND {String(index + 1).padStart(2, '0')}</span><strong>{song?.songTitle}</strong><p>{number(song?.battles)} battles → width {band.width.toFixed(4)}<br/>{number(song?.totalVolumeSol)} SOL → strength {band.strength.toFixed(4)}</p></article>;
              })}</div></details>
            </> : tab==='history' ? <div className="history-detail">
              <span className="eyebrow">QUICK BATTLE CHECKPOINT</span><h4>{number(stats.battles)} battles <small>{number(stats.indexedSongs)} indexed songs</small></h4>
              <button className="outline-button" disabled={!definition} onClick={rememberCheckpoint}><Icon name="history" size={14}/>Hold for comparison</button>
              {comparison&&<div className="comparison"><span className="eyebrow">{prettyDate(comparison.previous.checkedAt)} → {prettyDate(comparison.next.checkedAt)}</span><p>{comparison.sourceChanged?(comparison.materialChanged?'Recorded history changed the form.':'The source changed; this anatomy stayed the same.'):'These checkpoints contain the same source history.'}</p>{comparison.counts.filter(item=>item.delta!==0).map(item=><div key={item.field}><span>{item.field}</span><strong>{item.delta>0?'+':''}{number(item.delta)}</strong></div>)}</div>}
              <div className="song-history">{artist?.songs?.map((song,index)=><a key={song.musicLink} href={song.musicLink} target="_blank" rel="noreferrer"><span>{String(index+1).padStart(2,'0')}</span><div><strong>{song.songTitle}</strong><small>{number(song.battles)} battles · {number(song.wins)}W / {number(song.losses)}L</small></div><Icon name="arrow" size={11}/></a>)}</div>
            </div> : <div className="provenance">
              <div className="integrity-label"><Icon name="check" size={15}/>{evidence?'Definition reproduced':'No definition to verify'}</div>
              <p>{evidence ? 'The source, visual rules and form agree. This observation is unsigned; it does not prove control of the artist’s account.' : 'Select an artist with reconciled song history to inspect a reproducible definition.'}</p>
              <div className="proof-chain"><span>Observed history</span><i>↓</i><span>Material-v1 rules</span><i>↓</i><span>Reproducible form</span></div>
              <dl><dt>Artist root</dt><dd>{artist?.artistKey||'—'}</dd><dt>Observation time · UTC</dt><dd>{checkpoint?.checkedAt||'—'}</dd></dl>
              {['source','props','material'].map(key=><div className="hash-row" key={key}><span>{key==='props'?'Definition':key}</span><button className="hash-copy" disabled={!evidence} title={evidence?.hashes[key]} onClick={()=>copyHash(evidence.hashes[key])}><code>{shortHash(evidence?.hashes[key])}</code><Icon name="copy" size={12}/><span className="sr-only">Copy {key} fingerprint</span></button></div>)}
              <details className="source-details"><summary>Inspect source endpoints</summary>{checkpoint?.sources?.map((source,index)=><a key={index} href={source.uri} target="_blank" rel="noreferrer">{source.uri.replace('https://wavewarz.info/api/public/','')}<small>Observed {prettyDate(source.retrievedAt)}</small></a>)}</details>
              <p>Hashes bind bytes. They are not platform signatures or artist approval.</p>
            </div>}

          </div>
          <div className="export-panel"><button className="primary-button" disabled={!prepared || !!busy} onClick={()=>exportPng(false)}>Download still <span>↓</span></button><button className="outline-button" disabled={!definition || !!busy} onClick={exportDefinition}>Save definition <span>↧</span></button><button className="kit-button" disabled={!prepared||!!busy} onClick={()=>dialogRef.current.showModal()}><Icon name="kit" size={15}/>Create identity kit<Icon name="arrow" size={12}/></button><button type="button" className="card-button" disabled={!!busy} onClick={()=>cardDialogRef.current?.showModal()}>Print WavID card <span>▣</span></button></div>
        </aside>
      </div>
      <div className="history-strip"><div><span className="eyebrow">THE RECORDED MOMENT</span><span className="history-caption">Quick Battle history</span></div><div><strong>{number(stats.indexedSongs)}</strong><span>INDEXED SONGS</span></div><div><strong>{number(stats.battles)}</strong><span>BATTLES</span></div><div><strong>{number(stats.wins)}<em> / {number(stats.losses)}</em></strong><span>WINS / LOSSES</span></div><div><strong>{number(stats.totalVolumeSol ?? stats.volumeSol)}</strong><span>TRADING VOLUME · SOL</span></div></div>
      <p className="coverage-note">{sourceMode === 'imported' ? 'Imported checkpoint · supplied history has not been authenticated with WaveWarz.' : 'Leaderboard-derived checkpoint · source queries cover up to 500 artist rows and 500 songs ranked by volume. Counts describe those records, not a complete catalog or roster.'}</p>
      <footer><span>HISTORY LEAVES FORM.</span><span>WavID by OxQuan <b>·</b> Material-v1 / Studio 0.2</span></footer>
    </main>
    <dialog ref={dialogRef} className="export-dialog" aria-labelledby={`export-title-${instanceId}`}><button className="icon-button dialog-close" aria-label="Close export dialog" onClick={()=>dialogRef.current.close()}><Icon name="close"/></button><span className="eyebrow">THE ARTWORK + ITS EVIDENCE</span><h2 id={`export-title-${instanceId}`}>Keep the history<br/><em>with the form.</em></h2><p>An identity kit keeps this exact still, the portable source definition, and an unsigned verification receipt together. When this artist can birth a card, the kit also includes the printable face with the wave-code woven into the artwork.</p><div className="kit-contents"><span><Icon name="layers"/>Artwork.png</span><span><Icon name="source"/>Identity.json</span><span><Icon name="check"/>Receipt.json</span>{cardSpec.ok && <span><Icon name="layers"/>Card.png</span>}</div><label className="size-label">Still resolution<select value={exportSize} onChange={e=>setExportSize(Number(e.target.value))}><option value={1080}>1080 × 1080 · Standard</option><option value={2160}>2160 × 2160 · High resolution</option></select></label><p>The receipt records the image’s SHA-256, source and definition fingerprints, renderer version and frame. It establishes file relationships, not ownership.</p><button className="primary-button" disabled={!prepared||!!busy} onClick={()=>exportPng(true)}>Download identity kit <Icon name="download" size={16}/></button><label className="size-label loop-rate">Silent loop rate<select className="loop-fps" value={loopFps} disabled={!!busy} onChange={(event) => setLoopFps(Number(event.target.value))}><option value={15}>15 fps · 120 frames · includes poster 88</option><option value={30}>30 fps · every material frame</option><option value={10}>10 fps · 80 frames · skips poster 88</option></select></label><p>Eight seconds, no audio. 120 BPM is the visual clock, not a soundtrack. Preview may skip frames; this file does not. It is a browser H.264 recording, not the unrendered production master. Keep this tab visible.</p><button className="outline-button loop-export" disabled={!prepared||!!busy} onClick={exportLoop}>Download silent loop <Icon name="download" size={16}/></button></dialog>
    <dialog ref={cardDialogRef} className="export-dialog card-dialog" aria-labelledby={`card-title-${instanceId}`}>
      <button type="button" className="icon-button dialog-close" aria-label="Close card dialog" onClick={() => cardDialogRef.current?.close()}><Icon name="close"/></button>
      <span className="eyebrow">A CARD THAT OPENS THE ARTIST</span>
      <h2 id={`card-title-${instanceId}`}>Print the form<br/><em>with a door.</em></h2>
      <p>The WavID image is the scannable surface. The scanner reads a signal woven into the artwork and opens this card page. There is no QR square on the card. The link below is the same door, written out for typing or a later NFC tag. It does not change the material-v1 definition.</p>
      <label className="size-label">Public base URL
        <input value={cardBaseInput} onChange={(event) => setCardBaseInput(event.target.value)} spellCheck="false" autoCapitalize="none" autoCorrect="off" aria-label="Public base URL for the card link"/>
      </label>
      <label className="card-hash">
        <input type="checkbox" checked={cardStudioLink} onChange={toggleStudioLink}/>
        <span>Write the studio hash form of that link, so the text URL opens this demo on your network.</span>
      </label>
      {cardSpec.ok ? <>
        <p>The artwork resolves to</p>
        <code className="card-url">{cardSpec.payload}</code>
        <p>The card page links to</p>
        <code className="card-url">{cardSpec.audiusUrl}</code>
      </> : <p className="card-block" role="status">{cardSpec.reason} No Audius link was created.</p>}
      <p>Production cards use <code>https://wavewarz.info/wavid/card/&lt;handle&gt;</code>. A later NFC tag can store that same URL. This download does not write NFC.</p>
      <button type="button" className="primary-button" disabled={!prepared || !!busy || !cardSpec.ok} onClick={exportCard}>Download card kit <Icon name="download" size={16}/></button>
    </dialog>
  </div>;
}
