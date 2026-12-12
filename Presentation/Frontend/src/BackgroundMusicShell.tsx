import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {useSessionText} from './sessionLanguage.tsx';
import {ProductTitleBar} from './ProductTitleBar.tsx';
import {useNativeRangeDrag} from './useNativeRangeDrag.ts';
import type {BgmEdit,BgmQueue,BgmRuntimeState,BgmScope,BgmSnapshot} from './ProductionBgmFacade.ts';
import { WindowArt } from './themes/WindowArt.tsx';
import './fieldMusic.css';

export function BgmText({text,className=''}:{text:string;className?:string}){
  const anchor=useRef<HTMLSpanElement>(null),id=useId();
  const [point,setPoint]=useState<{left:number;top:number}|null>(null);
  function show(){
    const label=anchor.current;
    if(!label||label.scrollWidth<=label.clientWidth)return;
    const r=label.getBoundingClientRect();
    setPoint({left:Math.max(12,Math.min(r.left,window.innerWidth-412)),top:Math.max(8,Math.min(r.bottom+6,window.innerHeight-90))});
  }
  useEffect(()=>{if(!point)return;const hide=()=>setPoint(null),key=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape')hide();};window.addEventListener('resize',hide);window.addEventListener('scroll',hide,true);window.addEventListener('keydown',key);return()=>{window.removeEventListener('resize',hide);window.removeEventListener('scroll',hide,true);window.removeEventListener('keydown',key);};},[point]);
  return <><span ref={anchor} className={'bgm-track-name '+className} tabIndex={0} aria-describedby={point?id:undefined} onMouseEnter={show} onMouseLeave={()=>setPoint(null)} onFocus={show} onBlur={()=>setPoint(null)}>{text}</span>
    {point&&createPortal(<span id={id} role="tooltip" className="bgm-filename-tooltip" style={point}>{text}</span>,document.body)}</>;
}

// The thumb owns a gesture draft, never authored truth. Native scalar readback
// can update behind a held pointer without replacing the input or ending drag.
export function BgmVolume({label,value,disabled,onChange,kind,trackId}:{label:string;value:number;disabled:boolean;onChange:(value:number)=>Promise<void>;kind:'queue'|'track';trackId?:string}){
  const [draft,setDraft]=useState<number|null>(null),pending=useRef(0),settled=useRef(0),mounted=useRef(true);
  const capture=useNativeRangeDrag();
  useEffect(()=>()=>{mounted.current=false;},[]);
  const shown=draft??Math.round(value*100);
  function change(next:number){
    if(disabled||capture.ignoresInput())return;
    setDraft(next);const request=++pending.current;
    void onChange(next/100).finally(()=>{if(request===pending.current){settled.current=request;if(mounted.current&&!capture.active())setDraft(null);}});
  }
  const cancel=useCallback(()=>{
    if(capture.cancel()&&settled.current===pending.current)setDraft(null);
  },[capture]);
  useLayoutEffect(()=>{if(disabled)cancel();},[disabled,cancel]);
  useLayoutEffect(()=>{
    const visibility=()=>{if(document.hidden)cancel();};
    window.addEventListener('blur',cancel);window.addEventListener('pagehide',cancel);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      window.removeEventListener('blur',cancel);window.removeEventListener('pagehide',cancel);
      document.removeEventListener('visibilitychange',visibility);
    };
  },[cancel]);
  return <label className={'fm-fader bgm-volume bgm-volume--'+kind}><span>{label}</span><output>{shown}%</output>
    <input type="range" data-bgm-control={kind+'-volume'} data-track-id={trackId} aria-label={label} aria-valuetext={shown+'%'} min="0" max="100" step="1" disabled={disabled} value={shown} style={{'--gain':shown+'%'} as CSSProperties}
      onPointerDown={event=>{capture.start(event,false);}}
      onPointerMove={event=>{if(event.pointerType==='mouse'&&!(event.buttons&1)&&capture.owns(event))cancel();}}
      onPointerUp={event=>{if(capture.owns(event)){capture.end();if(settled.current===pending.current)setDraft(null);}}}
      onPointerCancel={event=>{if(capture.owns(event))cancel();}} onLostPointerCapture={event=>{if(capture.owns(event))cancel();}}
      onBlur={cancel} onKeyDown={capture.onKeyDown}
      onChange={event=>change(Number(event.currentTarget.value))}/></label>;
}

export function bgmStatus(queue:BgmQueue|null,runtime:BgmRuntimeState|null){
  if(!queue)return 'No Item selected';
  if(!queue.enabled)return 'Disabled';
  if(!runtime)return 'Loading runtime…';
  if(!runtime.active)return 'Not running';
  if(runtime.phase==='no-playable-track')return 'No playable track';
  if(runtime.phase==='pending-start')return 'Starting';
  if(runtime.phase==='waiting-for-executor')return 'Waiting';
  if(runtime.playbackState==='paused'&&runtime.currentTrackId)return 'Paused';
  if(runtime.phase==='playing')return 'Playing';
  return queue.tracks.length?'No Current track':'Empty queue';
}
const glyphs = {
  plus:'M12 5v14M5 12h14',
  up:'m6 14 6-6 6 6', down:'m6 10 6 6 6-6',
  trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  cue:'m5 7 8 5-8 5Zm10 0 6 5-6 5',
  playlist:'M3 5h17M3 11h10M3 17h6M19 10v8a3 3 0 1 1-3-3h3',
  levels:'M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4',
  note:'M9 17V5l11-2v12M9 9l11-2M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  item:'m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5',
  warning:'m12 3 9 17H3l9-17Zm0 6v4m0 3v.2'
};

function Glyph({name}:{name:keyof typeof glyphs}) {
  return <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={glyphs[name]}/>
  </svg>;
}

function Tool({control, label, glyph, disabled, onClick, showLabel=false}:{
  control:string;label:string;glyph:keyof typeof glyphs;disabled:boolean;onClick:()=>void;showLabel?:boolean;
}) {
  return <button type="button" data-bgm-control={control} aria-label={label} title={label}
    className={'fm-control fm-control--'+control+(showLabel?' with-label':'')} disabled={disabled} onClick={onClick}>
    <Glyph name={glyph}/>{showLabel&&label}
  </button>;
}

function SourceChannel({scope, queue, runtime}:{scope:BgmScope;queue:BgmQueue|null;runtime:BgmRuntimeState|null}) {
  const t=useSessionText();
  const track=queue?.tracks.find(candidate=>candidate.id===runtime?.currentTrackId);
  const status=t(bgmStatus(queue,runtime));
  // Configured source gain precedes the Session output mute. The native audio
  // layer owns that mute; this readout never estimates a signal level.
  const gain=track && queue ? Math.round(100*track.volume*queue.volume) : 0;
  return <div className="fm-bus" data-bgm-monitor={scope} data-current-track-id={runtime?.currentTrackId??''}>
    <div className="fm-bus-copy">
      <small><Glyph name={scope}/>{t(scope==='playlist'?'Playlist source':'Item source')}{track&&<em data-bgm-runtime-status>{status}</em>}</small>
      <strong className={track?'':'fm-instrument-idle'} title={track?.source}>
        {track ? track.alias||track.source : status}
      </strong>
    </div>
    <span className="fm-readout" title={t('Source gain before output mute')}>
      <span className="fm-level" aria-hidden="true" style={{'--level':gain+'%'} as CSSProperties}/>
      {track ? <>{gain}<em>%</em></> : '—'}
    </span>
  </div>;
}

function SourceMonitor({snapshot, playlist, item, outputMute}:{
  snapshot:BgmSnapshot;playlist:BgmRuntimeState|null;item:BgmRuntimeState|null;outputMute:OutputMute;
}) {
  const t=useSessionText();
  const transport=playlist?.playbackState??item?.playbackState;
  const sleeve = [playlist?.currentTrackId, item?.currentTrackId].join('') || snapshot.playlist.id;
  const turning=[playlist,item].some(r=>r?.playbackState==='playing' && r.active && r.phase==='playing' && r.currentTrackId);
  const sceneState=transport==='playing'?'Scene playing':transport==='paused'?'Scene paused':transport==='stopped'?'Scene stopped':'Connecting…';
  return <section className="fm-screen" aria-label={t('Source monitor')}>
    <h1><Glyph name="levels"/>{t('Source monitor')}</h1>
    <div className="fm-album"><div className="fm-deck" aria-hidden="true">
      <div className={'fm-record'+(turning?' is-turning':'')}><i/></div>
      <div className="fm-sleeve">
        <WindowArt kind="music" source={sleeve}/>
      </div>
    </div>
    <div className="fm-playing">
      <h2 title={snapshot.playlist.alias}>{snapshot.playlist.alias}</h2>
      <div className={'fm-lamp'+(outputMute?' muted':turning?' on':'')} role="status" data-output-mute={outputMute??'off'}><i/>
        {outputMute&&<strong>{t(outputMute==='applied'?'Output muted':'Mute requested')} · </strong>}{t(sceneState)}
      </div>
    </div>
    </div>
    <div className="fm-signals">
      <SourceChannel scope="playlist" queue={snapshot.playlistQueue} runtime={playlist}/>
      <SourceChannel scope="item" queue={snapshot.itemQueue} runtime={item}/>
    </div>
  </section>;
}

type OutputMute = 'applied'|'requested'|null;
type MusicShellProps = {
  outputMute:OutputMute;
  snapshot:BgmSnapshot;
  playlistRuntime:BgmRuntimeState|null; itemRuntime:BgmRuntimeState|null;
  playlistSelection:string|null; itemSelection:string|null;
  onSelect:(scope:BgmScope,id:string)=>void; onItem:(id:string|null)=>void;
  onEdit:(scope:BgmScope,edit:BgmEdit)=>Promise<void>; onUse:(scope:BgmScope,id:string)=>Promise<void>;
  notice:string; unavailable:boolean;
};

const modes = {'current-single-loop':'Loop track','list-loop':'Loop queue',shuffle:'Shuffle'};
const failures:Record<string,string> = {
  'open-failure':'File could not be opened', 'no-audio-stream':'No audio stream',
  'decoder-unavailable':'Decoder unavailable', 'decode-failure':'Audio could not be decoded',
  'resample-failure':'Audio conversion failed', 'resource-failure':'Audio resource unavailable',
  'allocation-failure':'Insufficient audio resources', 'registration-failure':'Mixer connection failed',
  'input-failed':'Audio input failed', unknown:'Unknown cause'
};

function QueueEditor({scope, snapshot, runtime, selection, onSelect, onItem, onEdit, onUse, disabled}:{
  scope:BgmScope;snapshot:BgmSnapshot;runtime:BgmRuntimeState|null;selection:string|null;
  onSelect:MusicShellProps['onSelect'];onItem:MusicShellProps['onItem'];onEdit:MusicShellProps['onEdit'];
  onUse:MusicShellProps['onUse'];disabled:boolean;
}) {
  const t=useSessionText(),rows=useRef(new Map<string,HTMLButtonElement>());
  const itemScope=scope==='item';
  const queue=itemScope?snapshot.itemQueue:snapshot.playlistQueue;
  const tracks=queue?.tracks??[];
  const index=tracks.findIndex(track=>track.id===selection);
  const selected=tracks[index];
  useLayoutEffect(()=>{
    if(selection)rows.current.get(selection)?.scrollIntoView({block:'nearest'});
  },[selection,index]);
  const failure=runtime?.lastFailedAttempt;
  const failed=tracks.find(track=>track.id===failure?.trackId);
  const canUse=Boolean(queue?.enabled && runtime?.active && runtime.exists && runtime.switchEligible
    && runtime.currentTrackId && runtime.phase!=='no-playable-track' && selected && selected.id!==runtime.currentTrackId);
  const scopeName=t(itemScope?'Item BGM':'Playlist Global BGM');
  function rowKey(event:KeyboardEvent<HTMLButtonElement>,i:number) {
    const keys:Record<string,number>={ArrowDown:Math.min(i+1,tracks.length-1),ArrowUp:Math.max(i-1,0),Home:0,End:tracks.length-1};
    if (!(event.key in keys)) return;
    event.preventDefault();
    const id=tracks[keys[event.key]].id;
    onSelect(scope,id);
    rows.current.get(id)?.focus();
    rows.current.get(id)?.scrollIntoView({block:'nearest'});
  }
  return <section data-scope={scope} data-phase={runtime?.phase??''} data-current-track-id={runtime?.currentTrackId??''} aria-label={scopeName}>
    <div className="fm-queue-settings"><div className="fm-owner">
      <span className="fm-small">{t(itemScope?'Media item':'Playlist')}</span>
      {itemScope?<select data-bgm-control="item-chooser" aria-label={t('Edit Item BGM')} value={snapshot.selectedItemId??''}
        disabled={disabled||!snapshot.items.length} onChange={e=>onItem(e.currentTarget.value||null)}>
        {!snapshot.items.length&&<option value="">{t('No Item selected')}</option>}
        {snapshot.items.map(item=><option key={item.id} value={item.id}>{item.alias}</option>)}</select>
        :<strong><BgmText text={snapshot.playlist.alias}/></strong>}</div>
      <label className="fm-enable"><input type="checkbox" data-bgm-control="enabled" checked={queue?.enabled??false}
        disabled={disabled||!queue} onChange={e=>void onEdit(scope,{type:'BgmSetEnabled',enabled:e.currentTarget.checked})}/><i aria-hidden="true"/>{t('Enabled')}</label>
      <select data-bgm-control="mode" aria-label={scopeName+' '+t('Queue Mode')} value={queue?.mode??'list-loop'}
        disabled={disabled||!queue} onChange={e=>void onEdit(scope,{type:'BgmSetQueueMode',mode:e.currentTarget.value as BgmQueue['mode']})}>
        {Object.entries(modes).map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select>
      <BgmVolume label={t('Queue Volume')} value={queue?.volume??0} disabled={disabled||!queue} kind="queue"
        onChange={value=>onEdit(scope,{type:'BgmSetQueueVolume',value})}/>
    </div>
    <div className="fm-table">
      <div className="fm-columns" aria-hidden="true"><span>{t('No.')}</span><span>{t('Track')}</span><span>{t('State')}</span><span>{t('File')}</span></div>
      <div className="fm-rows" role="group" aria-label={scopeName+' '+t('tracks')}>
        {!tracks.length&&<div className="fm-no-tracks">
          <span aria-hidden="true"><Glyph name="note"/></span>
          {t(queue?'No music added':'No Item selected')}
        </div>}
        {tracks.map((track,i)=>{
          const chosen=track.id===selection,current=track.id===runtime?.currentTrackId,attempt=track.id===failure?.trackId;
          const extension=track.source.match(/\.([a-z\d]{1,5})$/i)?.[1]?.toUpperCase()??'—';
          return <button key={track.id} type="button" data-track-id={track.id} data-selected={chosen} data-current={current} data-failed={attempt}
            className={'fm-track bgm-track-row'+(chosen?' chosen':'')} title={track.source} aria-pressed={chosen}
            aria-current={current?'true':undefined} tabIndex={(index<0?0:index)===i?0:-1}
            ref={node=>{if(node)rows.current.set(track.id,node);else rows.current.delete(track.id);}}
            onClick={()=>onSelect(scope,track.id)} onKeyDown={event=>rowKey(event,i)}>
            <span className="fm-num">{current?<Glyph name="levels"/>:String(i+1).padStart(2,'0')}</span><span className="fm-tname">{track.alias||track.source}</span>
            <span className={'fm-state'+(attempt?' is-failed':'')}>{current&&<><i/>{t('Current')}</>}{attempt&&<Glyph name="warning"/>}
              {attempt&&!current&&t('Failed attempt')}</span><span className="fm-format">{extension}</span>
          </button>;
        })}
      </div>
    </div>
    {selected&&<div className="fm-inspector"><div className="fm-inspect"><div className="fm-selected"><span className="fm-small">{t('Selected track')}</span>
      <strong><BgmText text={selected.alias||selected.source}/></strong><small><BgmText text={selected.source}/></small></div>
      <BgmVolume key={selected.id} kind="track" trackId={selected.id} label={t('Track Volume')}
        value={selected.volume} disabled={disabled} onChange={value=>onEdit(scope,{type:'BgmSetTrackVolume',trackId:selected.id,value})}/></div>
      <div className="fm-tools"><Tool control="use" label={t('Use now')} glyph="cue" disabled={disabled||!canUse} showLabel onClick={()=>void onUse(scope,selected.id)}/>
        <span/><Tool control="move-up" label={t('Move Up')} glyph="up" disabled={disabled||index<=0} onClick={()=>void onEdit(scope,{type:'BgmMoveTrack',trackId:selected.id,direction:-1})}/>
        <Tool control="move-down" label={t('Move Down')} glyph="down" disabled={disabled||index>=tracks.length-1} onClick={()=>void onEdit(scope,{type:'BgmMoveTrack',trackId:selected.id,direction:1})}/>
        <Tool control="remove" label={t('Remove')} glyph="trash" disabled={disabled} onClick={()=>void onEdit(scope,{type:'BgmRemoveTrack',trackId:selected.id})}/>
      </div></div>}
    {failure&&<p className="fm-failure" role="status" data-bgm-failure><Glyph name="warning"/>{t('Failed attempt')} · <span title={failed?.source}>{failed?.alias||failed?.source||t('Previous source')}</span> · {t(failures[failure.code]??'Unknown cause')}</p>}
  </section>;
}

export function BackgroundMusicShell({snapshot,outputMute,playlistRuntime,itemRuntime,playlistSelection,itemSelection,onSelect,onItem,onEdit,onUse,notice,unavailable}:MusicShellProps) {
  const t=useSessionText(),[chosenScope,setScope]=useState<BgmScope>('playlist');
  const scope=chosenScope==='item'&&snapshot.selectedItemId?'item':'playlist';
  const queue=scope==='playlist'?snapshot.playlistQueue:snapshot.itemQueue;
  const busy=snapshot.busy||unavailable;
  return <div className="background-music-shell bgm-production" data-bootstrap-state="ready" data-playlist-id={snapshot.playlist.id}
    data-document-incarnation={snapshot.documentIncarnation} data-revision={snapshot.revision} data-dirty={snapshot.dirty}
    data-selected-item-id={snapshot.selectedItemId??''} data-language={snapshot.language}>
    <ProductTitleBar text={t} beforeDrag={<span className="bgm-chrome-title">{t('Background Music')}</span>}/>
    <main className="bgm-scroller" aria-label={t('Background music configuration')}><div className="fm-room">
      <SourceMonitor snapshot={snapshot} outputMute={outputMute} playlist={playlistRuntime} item={itemRuntime}/>
      <section className="fm-library"><div className="fm-tabs"><div role="group" aria-label={t('Music queue')}>
        {(['playlist','item'] as const).map(id=><button key={id} type="button" data-bgm-scope-tab={id} aria-pressed={scope===id}
          aria-label={t(id==='playlist'?'Playlist Global BGM':'Item BGM')} disabled={id==='item'&&!snapshot.selectedItemId}
          onClick={()=>setScope(id)}><Glyph name={id}/>{t(id==='playlist'?'Playlist music':'Item music')}
          <span>{id==='playlist'?snapshot.playlistQueue.tracks.length:snapshot.itemQueue?.tracks.length??0}</span></button>)}</div>
        <Tool control="add" glyph="plus" label={t(snapshot.pending?.scope===scope?'Choosing files…':'Add tracks')} showLabel
          disabled={busy||!queue||!!snapshot.pending} onClick={()=>void onEdit(scope,{type:'BgmAddTracks'})}/>
      </div>
      <QueueEditor key={scope==='item'?snapshot.selectedItemId:'playlist'} scope={scope} snapshot={snapshot}
        runtime={scope==='playlist'?playlistRuntime:itemRuntime} selection={scope==='playlist'?playlistSelection:itemSelection}
        onSelect={onSelect} onItem={onItem} onEdit={onEdit} onUse={onUse} disabled={busy}/>
      </section></div></main>
    <footer className="bgm-footer"><span>{t(snapshot.dirty?'Unsaved changes':'Saved')}</span>
      <span role="status" aria-live="polite" data-bgm-notice>{unavailable?t('Music editor unavailable'):notice}</span></footer>
  </div>;
}
