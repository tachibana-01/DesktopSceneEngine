import {useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties, type RefObject} from 'react';
import type {EntityMenuTarget} from './SessionLibrary';
import {useSessionText, displayText} from './sessionLanguage';
import {findItem, findPlaylist, type SessionReadState} from './sessionReadProjection';
import {InspectorPercent, ItemFields, PlaylistFields, type SessionInspectorAdapter} from './SessionInspector';
import {usePointerDragCapture} from './usePointerDragCapture';
import {FieldworkPanel} from './FieldworkPanel';
import {PlaybackModeIcon} from './PlaybackModeIcon';
import {useNativePreviewOverlay} from './NativePreviewOverlayScope';
import {prepareProductWindow} from './productWindowHost';
import {useTheme} from './themes/theme';
import {useSequenceOrder} from './useSequenceOrder';
import type {SequenceMode} from './sessionPlaybackSequence';
import {FilmstripPhoto, FilmstripDuration} from './FieldworkFilmstrip';
import {FieldworkIdentify} from './FieldworkIdentify.tsx';
import {ProductSessionBar} from './ShellTitleBar';
import type {MainWindowSnapshot} from './ProductionSessionTypes';
import {snapshotDisplayFacts} from './ProductionSessionProjection';
import type {SessionItem, SessionPlaylist} from './sessionTypes';

const paths = {
  grid:'M3 3h6v6H3z M13 3h6v6h-6z M3 13h6v6H3z M13 13h6v6h-6z',
  strip:'M2 3h18v10H2z M2 17h4 M9 17h4 M16 17h4',
  search:'M16 9.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z M14 14l6 6',
  locate:'M18 11a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M11 1v4 M11 17v4 M1 11h4 M17 11h4 M12 11a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  layers:'M2 7l9-4 9 4-9 4zM2 11l9 4 9-4M2 15l9 4 9-4',
  file:'M4 2h10l4 4v14H4z M13 2v5h5 M7 11h8 M7 15h8',
  folder:'M2 6h6l2 2h10v10H2z', eye:'M1 11s4-6 10-6 10 6 10 6-4 6-10 6S1 11 1 11z M14 11a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  music:'M8 17V6l10-2v11 M8 9l10-2 M8 17a3 2 0 1 1-6 0 3 2 0 0 1 6 0z M18 15a3 2 0 1 1-6 0 3 2 0 0 1 6 0z',
  monitor:'M2 4h18v12H2z M11 16v3 M7 19h8', plus:'M11 4v14 M4 11h14', more:'M4 11h1 M10 11h1 M16 11h1',
  film:'M2 4h18v14H2z M6 4v14 M16 4v14 M2 8h4 M2 14h4 M16 8h4 M16 14h4',
  settings:'M3 6h6 M13 6h6 M3 15h10 M17 15h2 M9 3v6 M13 12v6',
  play:'m7 3 12 8-12 8z', pause:'M7 4v14 M15 4v14', prev:'M4 4v14 M17 4 7 11l10 7z', next:'M18 4v14 M5 4l10 7-10 7z',
  sound:'M2 8h4l5-4v14l-5-4H2z M15 6a7 7 0 0 1 0 10 M17 3a10 10 0 0 1 0 16',
  mute:'M2 8h4l5-4v14l-5-4H2z M15 8l6 6 M21 8l-6 6', focus:'M3 8V3h5 M14 3h5v5 M19 14v5h-5 M8 19H3v-5'
};
type Glyph = keyof typeof paths;
export function FIcon({name, size=16}: {name:Glyph; size?:number}) {
  return <svg className="fw-icon" aria-hidden="true" width={size} height={size} viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]}/></svg>;
}
export function Tool({label,glyph,run,prepare,disabled,iconOnly=false,primary=false,pressed,className=''}:{
  label:string;glyph:Glyph;run:(button:HTMLButtonElement)=>void;prepare?:()=>void;disabled?:boolean;iconOnly?:boolean;primary?:boolean;pressed?:boolean;className?:string;
}) {
  return <button type="button" className={(iconOnly?'fw-ib':'fw-btn')+(primary?' accent':'')+' '+className} title={label}
    aria-label={label} disabled={disabled} aria-pressed={pressed} onPointerEnter={disabled?undefined:prepare} onFocus={prepare}
    onClick={e=>run(e.currentTarget)}><FIcon name={glyph}/>{!iconOnly && label}</button>;
}
const pad = (n:number) => String(n).padStart(2,'0');
const modes: Record<SequenceMode,string> = {'list-loop':'List Loop',random:'Random','repeat-current':'Repeat Current'};
type Props={
  onHide?:()=>void;
  snapshot:MainWindowSnapshot;state:SessionReadState;model:SessionInspectorAdapter;documentAllowed:boolean;runtimeAllowed:boolean;viewAllowed:boolean;
  onMenu:(target:EntityMenuTarget)=>void; onFile:(anchor:HTMLElement)=>void; onSelect:(entity:'playlist'|'item',id:string)=>void;
  onPlay:(entity:'playlist'|'item',id:string)=>void; onAddPlaylist:()=>void; onAddMedia:(id:string)=>void; onMusic:(id:string)=>void;
  onMode:(id:string|null,mode:SequenceMode)=>void; onMasterToggle:(id:string)=>void; masterBusy:(id:string)=>boolean;
  onDeploy:()=>void;deployPending?:'deploy'|'undeploy'; onIdentify:()=>void;onBoundary:(value:boolean)=>void;onBackground:(mode:'cover'|'reveal')=>void;
  previewSurface:RefObject<HTMLDivElement|null>;monitor:(focus:boolean,toggleFocus:()=>void,locate:()=>void)=>ReactNode;
};
function Policy({value,onChange,label,disabled,scope}:{value:SequenceMode;onChange:(v:SequenceMode)=>void;label:string;disabled?:boolean;scope:'project'|'playlist'}) {
  const t=useSessionText(), overlay=useNativePreviewOverlay('floating');
  const id='ed-mode-'+scope, tip=t(label)+' · '+t(modes[value]);
  const menu=useRef<HTMLDivElement>(null);
  return <><button type="button" className="fw-ib ed-mode" title={tip} aria-label={tip} aria-haspopup="menu"
    popoverTarget={id} disabled={disabled} style={{anchorName:'--'+id} as CSSProperties}><PlaybackModeIcon mode={value}/></button>
    <div id={id} popover="auto" ref={menu} role="menu" aria-label={t(label)} className="ed-mode-menu" data-scope={scope}
      data-native-preview-overlay={overlay} style={{positionAnchor:'--'+id} as CSSProperties}
      onToggle={e=>{if(e.newState==='open')menu.current?.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus();}}
      onKeyDown={e=>{
        const rows=Array.from(e.currentTarget.querySelectorAll('button')), n=rows.indexOf(document.activeElement as HTMLButtonElement);
        const next=({ArrowUp:(n+rows.length-1)%rows.length,ArrowDown:(n+1)%rows.length,Home:0,End:rows.length-1})[e.key];
        if(next!==undefined){e.preventDefault();rows[next].focus();}
      }}>
      {(Object.keys(modes) as SequenceMode[]).map(mode=><button type="button" role="menuitemradio" aria-checked={mode===value}
        key={mode} onClick={()=>{menu.current?.hidePopover();if(mode!==value)onChange(mode);}}>
        <PlaybackModeIcon mode={mode}/>{t(modes[mode])}</button>)}
    </div></>;
}

function IndexDivider({onWidth,min,maxFraction}:{min:number;maxFraction:number;onWidth:(width:number)=>void}) {
  const t=useSessionText(), divider=useRef<HTMLDivElement>(null), capture=usePointerDragCapture<HTMLDivElement>();
  const anchor=useRef({client:0,width:0,direction:1});
  const [size,setSize]=useState({width:182,max:400});
  useLayoutEffect(()=>{
    const index=divider.current!.previousElementSibling as HTMLElement, layout=index.parentElement!;
    const measure=()=>{const width=Math.round(index.getBoundingClientRect().width), max=Math.max(min,Math.min(600,Math.floor(layout.clientWidth*maxFraction)));
      setSize(old=>old.width===width&&old.max===max?old:{width,max});};
    const watch=new ResizeObserver(measure);watch.observe(layout);watch.observe(index);measure();
    return ()=>watch.disconnect();
  },[min,maxFraction]);
  const direction=()=>divider.current!.getBoundingClientRect().left < divider.current!.previousElementSibling!.getBoundingClientRect().left ? -1 : 1;
  const change=(value:number)=>onWidth(Math.max(min,Math.min(size.max,Math.round(value))));
  return <div ref={divider} className="ed-divider" role="separator" aria-label={t('Resize playlist index')} aria-orientation="vertical"
    aria-valuemin={min} aria-valuemax={size.max} aria-valuenow={size.width} aria-controls="ed-project-index" tabIndex={0}
    onPointerDown={e=>{if(capture.start(e)){e.preventDefault();e.currentTarget.focus();anchor.current={client:e.clientX,width:size.width,direction:direction()};}}}
    onPointerMove={e=>{if(!capture.owns(e))return;if(e.pointerType==='mouse'&&!(e.buttons&1)){capture.end();return;}change(anchor.current.width+anchor.current.direction*(e.clientX-anchor.current.client));}}
    onPointerUp={e=>{if(capture.owns(e))capture.end();}} onPointerCancel={capture.end} onLostPointerCapture={capture.end}
    onKeyDown={e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight'&&e.key!=='Home'&&e.key!=='End')return;
      e.preventDefault();change(e.key==='Home'?min:e.key==='End'?size.max:size.width+direction()*(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?32:8));}}/>;
}

const verticalSize='(min-width:1040px)';
// Each Main window owns one document. Keep its print across edits and layout changes.
const orbitPrint = Math.random() < .5 ? 'skyline' : 'stargazer';
export function FieldworkMain(props:Props) {
  const {snapshot,state,model,onMenu,onSelect,onPlay}=props, t=useSessionText();
  const facts=snapshotDisplayFacts(snapshot), doc=snapshot.audioEffects.documentIncarnation, lists=state.project.playlists;
  const p=findPlaylist(state,state.selectedPlaylistId), i=findItem(state,state.selectedItemId)?.item;
  const [scope,setScope]=useState<'media'|'playlist'>('media');
  const [focused,setFocused]=useState(false), [expanded,setExpanded]=useState(false), [view,setView]=useState(false);
  const [properties,setProperties]=useState<{playlistId:string;itemId?:string}|null>(null);
  const opener=useRef<HTMLButtonElement|null>(null);
  const editingPlaylist=properties&&findPlaylist(state,properties.playlistId);
  const editingItem=editingPlaylist?.items.find(item=>item.id===properties?.itemId);
  const [indexWidth,setIndexWidth]=useState<number|null>(null);
  const disabled=Boolean(model.readOnly),target=scope==='media'?i:p;
  const displayed=snapshot.document.path?snapshot.document.displayName:t('Untitled project');
  const display=displayText(snapshot.language.effective,facts.label);
  const deployText=props.deployPending ? t(props.deployPending==='deploy'?'Deploying…':'Undeploying…') : t(facts.retained?'Undeploy':'Deploy');
  const [tileSize,setTileSize]=useState(164);
  const [grid,setGrid]=useState(false), [query,setQuery]=useState('');
  const search=useRef<HTMLInputElement>(null), strip=useRef<HTMLDivElement>(null);
  const filter=query.trim().toLowerCase();
  // One breakpoint switches the layout and its input axis together.
  const theme=useTheme();
  const verticalTheme=theme==='miku-orbit'||theme==='ferrari';
  const [wide,setWide]=useState(()=>verticalTheme&&matchMedia(verticalSize).matches);
  useLayoutEffect(()=>{
    if(!verticalTheme)return;
    const query=matchMedia(verticalSize);
    const update=()=>setWide(query.matches);
    update();
    query.addEventListener('change',update);
    return ()=>query.removeEventListener('change',update);
  },[verticalTheme]);
  const verticalStrip=verticalTheme&&wide&&!grid&&!focused;
  const orderLists=useSequenceOrder('vertical',(playlistId,direction)=>
    model.authoredIntent?.({type:'MovePlaylist',payload:{playlistId,direction}}));
  const orderItems=useSequenceOrder(verticalStrip?'vertical':'horizontal',(itemId,direction)=>
    model.authoredIntent?.({type:'MoveItem',payload:{playlistId:p!.id,itemId,direction}}));
  const reset=()=>{setIndexWidth(null);setTileSize(164);setGrid(false);setQuery('');setExpanded(false);setFocused(false);setScope('media');setView(false)};
  useEffect(()=>{setProperties(null);setQuery('');setScope(state.selectedItemId?'media':'playlist')},[doc]);
  function openSearch(){
    setFocused(false);setExpanded(false);setGrid(true);
    requestAnimationFrame(()=>{search.current?.focus();search.current?.select();});
  }
  function locate(){
    if(!state.activeItemId)return;
    setFocused(false);setExpanded(false);setQuery('');setScope('media');
    onSelect('item',state.activeItemId);
    if(i?.id===state.activeItemId)strip.current?.querySelector('.chosen')?.scrollIntoView({block:'nearest',inline:'center'});
  }
  useLayoutEffect(()=>{
    const root=strip.current;
    if(!root||focused||filter)return;
    const selected=root.querySelector('.chosen');
    if(selected)selected.scrollIntoView({block:'nearest',inline:'nearest'});
    else root.scrollTo(0,0);
  },[doc,p?.id,i?.id,grid,focused,filter,verticalStrip]);
  useLayoutEffect(()=>{
    document.querySelector('.ed-list-row.chosen')?.scrollIntoView({block:'nearest'});
  },[p?.id]);
  useEffect(()=>{
    const root=strip.current;
    if(!root||grid||verticalStrip)return;
    const wheel=(e:WheelEvent)=>{
      if(!e.deltaY||e.deltaX||e.ctrlKey||e.shiftKey)return;
      e.preventDefault();
      root.scrollLeft+=e.deltaY*(e.deltaMode===1?16:1);
    }
    root.addEventListener('wheel',wheel,{passive:false});
    return ()=>root.removeEventListener('wheel',wheel);
  },[grid,verticalStrip]);
  useEffect(()=>{
    function key(event:KeyboardEvent){
      if(event.defaultPrevented||event.isComposing||event.metaKey||event.altKey||document.querySelector('dialog[open],:popover-open'))return;
      if(event.ctrlKey){
        if(event.key.toLowerCase()==='f'){event.preventDefault();openSearch();}
        return;
      }
      if(event.key==='Escape'){
        if(focused||expanded){setFocused(false);setExpanded(false);}
        else if(query)setQuery('');
        else if(grid)setGrid(false);
      }else if(event.key.toLowerCase()==='f' && !(event.target as Element)?.closest('input,select,button,textarea,[contenteditable]')) setFocused(v=>!v);
    }
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[focused,expanded,grid,query]);
  function menu(entity:'playlist'|'item',id:string,anchor:HTMLElement){
    const box=anchor.getBoundingClientRect();onMenu({entity,id,x:box.left,y:box.bottom+3});
  }
  const contextMenu=(entity:'playlist'|'item',id:string)=>(e:React.MouseEvent)=>{
    e.preventDefault();if(!disabled)onMenu({entity,id,x:e.clientX,y:e.clientY});
  };
  function browseFrame(event:React.KeyboardEvent<HTMLButtonElement>){
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const cards=event.currentTarget.closest('.ed-filmstrip')!.querySelectorAll<HTMLButtonElement>('.ed-card-pick');
    const index=Array.prototype.indexOf.call(cards,event.currentTarget);
    let next:number;
    switch(event.key){
      case 'ArrowLeft': next=Math.max(0,index-1);break;
      case 'ArrowRight': next=Math.min(cards.length-1,index+1);break;
      case 'ArrowUp':case 'ArrowDown':{
        if(!grid&&!verticalStrip)return;
        const columns=verticalStrip ? 1 : getComputedStyle(strip.current!).gridTemplateColumns.split(' ').length;
        next=Math.max(0,Math.min(cards.length-1,index+(event.key==='ArrowUp'?-columns:columns)));
        break;
      }
      case 'Home': next=0;break;
      case 'End': next=cards.length-1;break;
      default: return;
    }
    event.preventDefault();
    if(next!==index){cards[next].focus();cards[next].click();}
  }
  function editGain(value:number){
    if(!p)return;
    if(scope==='media'&&i)return model.authoredIntent?.({type:'SetItemGain',payload:{playlistId:p.id,itemId:i.id,value}});
    return model.authoredIntent?.({type:'SetPlaylistMaster',payload:{playlistId:p.id,value}});
  }
  const duration={documentId:doc,activeId:state.activeItemId,activeSeconds:state.runtime?.duration};
  function frame(list:SessionPlaylist,row:SessionItem,n:number){
    const filename=row.source.split(/[\\/]/).pop()!;
    if(filter && !row.alias.toLowerCase().includes(filter) && !filename.toLowerCase().includes(filter))return null;
    return <article key={row.id} data-entity-id={row.id}
      className={'ed-cell item-entity'+(i?.id===row.id?' chosen':'')+(!row.enabled||!list.enabled?' disabled':'')} onContextMenu={contextMenu('item',row.id)}>
      <button className="ed-card-pick" {...(!filter&&orderItems(row.id,n))} aria-pressed={i?.id===row.id} disabled={disabled}
        title={[row.alias,filename!==row.alias&&filename].filter(Boolean).join('\n')} onKeyDown={browseFrame}
        onClick={()=>{setScope('media');onSelect('item',row.id)}} onDoubleClick={()=>props.runtimeAllowed&&list.enabled&&row.enabled&&onPlay('item',row.id)}>
        <FilmstripPhoto documentId={doc} item={row} ordinal={pad(n+1)} active={row.id===state.activeItemId} metadata/>
        {filter&&<span className="ed-hit-list">{list.alias}</span>}</button>
      <div className="ed-hover-actions"><Tool glyph="play" label={t('Play')+' '+row.alias} iconOnly disabled={!props.runtimeAllowed||!list.enabled||!row.enabled} run={()=>onPlay('item',row.id)}/>
        <Tool glyph="more" label={t('Commands for item')+' '+row.alias} run={b=>menu('item',row.id,b)} disabled={disabled} iconOnly/></div>
    </article>;
  }
  const frames=filter?lists.flatMap(list=>list.items.map((row,n)=>frame(list,row,n))).filter(Boolean):
    p?.items.map((row,n)=>frame(p,row,n))??[];
  const [sceneWidth,sceneHeight]=state.project.canvasAspect;
  return <><ProductSessionBar text={t} onHide={props.onHide} documentTitle={<div className="ed-document">
      <h1 title={displayed}>{displayed}</h1>
      <span className={'ed-save'+(snapshot.document.dirty?' changed':'')}>{t(snapshot.document.dirty?'Unsaved changes':snapshot.document.path?'Saved':'New document')}</span>
    </div>} actions={<div className="ed-tools"><Tool label={t('File')} glyph="file" run={props.onFile} disabled={!props.documentAllowed} className="session-project-trigger"/>
        <Tool label={t('Music')} glyph="music" prepare={()=>prepareProductWindow('music')} run={()=>p&&props.onMusic(p.id)} disabled={disabled||!p}/>
        <Tool label={t('View')} glyph="eye" run={()=>{
          if(view)document.querySelector<HTMLElement>('[data-property-kind="view"]')?.focus();
          else setView(true);
        }}/>
        <Tool label={deployText} glyph="monitor" run={props.onDeploy} disabled={!props.viewAllowed||Boolean(props.deployPending)||!facts.deploymentEnabled} primary={!facts.retained} className={'deployment-action'+(facts.retained?' ed-live':'')}/></div>
    }/>
    <main className={'ed-page'+(focused?' ed-focus':grid?' ed-grid':verticalStrip?' ed-bands':'')} style={{'--strip-ratio':sceneWidth/sceneHeight} as CSSProperties}>
    <div className="ed-mobile"><button className="fw-btn" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{t('Playlists and properties')}</button></div>
    <div className="ed-layout" style={indexWidth===null?undefined:{'--ed-chosen-width':indexWidth+'px'} as CSSProperties}><aside id="ed-project-index" data-orbit-print={verticalStrip&&theme==='miku-orbit' ? orbitPrint : undefined} className={'ed-index'+(expanded?' open':'')}>
      {theme==='redbull'&&!grid&&<div className="rb-sidepod" aria-hidden="true"/>}
      {theme==='ferrari'&&!grid&&<div className="sf-crest" aria-hidden="true"/>}
      <div className="ed-block-title"><h2><FIcon name="layers"/>{t('Playlists')} <small>{pad(lists.length)}</small></h2><div className="ed-list-actions"><Policy scope="project" label="Project sequence policy" value={state.project.playlistMode} onChange={v=>props.onMode(null,v)} disabled={disabled}/><Tool label={t('Add Playlist')} glyph="plus" run={props.onAddPlaylist} iconOnly disabled={disabled}/></div></div>
      <div className="ed-list" aria-label={t('Project Playlists')}>{lists.map((list,n)=><div key={list.id} data-entity-id={list.id} className={'ed-list-row playlist-entity'+(p?.id===list.id?' chosen':'')} onContextMenu={contextMenu('playlist',list.id)}>
        <button className="ed-pick-list" type="button" {...orderLists(list.id,n)} disabled={disabled} aria-pressed={p?.id===list.id} title={list.alias}
          onClick={()=>{setQuery('');setScope('playlist');onSelect('playlist',list.id)}} onDoubleClick={()=>props.runtimeAllowed&&list.enabled&&onPlay('playlist',list.id)}>
          <span className="ed-cover">{list.items[0]?<FilmstripPhoto item={list.items[0]} documentId={doc}/>:<FIcon name="film" size={14}/>}</span>
          <span className={'entity-alias'+(!list.enabled?' ed-disabled':'')}>{list.alias}</span></button>
        {state.activePlaylistId===list.id && <i className="ed-active-list" title={t('Active')}/>}<small>{pad(list.items.length)}</small>
        <Tool glyph="more" label={t('Commands for playlist')+' '+list.alias} run={b=>menu('playlist',list.id,b)} iconOnly disabled={disabled}/></div>)}
        {!lists.length&&<p className="ed-hint">{t('No playlists')}</p>}</div>
      <section className="ed-inspect" data-inspector-context={target?scope:'none'}><div className="ed-inspector-head"><div className="ed-block-title"><h2><FIcon name="settings"/>{t('Inspector')}</h2></div>
        <div className="ed-scope">{(['media','playlist'] as const).map(value=><button key={value} aria-pressed={scope===value} onClick={()=>setScope(value)}>{t(value==='media'?'Media':'Playlist')}</button>)}</div></div>
        {target&&p ? <><div className="ed-identity">{(scope==='media'?i:p.items[0]) && <FilmstripPhoto documentId={doc} item={(scope==='media'?i:p.items[0])!}/>}
          <small>{t(scope==='media'?(i?.kind==='video'?'Video':'Image'):'Playlist')}</small><h3 title={target.alias}>{target.alias}</h3></div>
          {scope==='media'&&i?<div className="ed-facts"><span>{t('Duration')}</span><b><FilmstripDuration {...duration} items={[i]}/></b><span>{t('Canvas fit')}</span><b>{t({'auto-fill':'Auto Fill',native:'Native',custom:'Custom'}[i.presentation.mediaPresentation.mode])}</b></div>:
          <div className="ed-facts"><span>{t('Sequence')}</span><b>{t(modes[p.itemMode])}</b><span>{t('Length')}</span><b><FilmstripDuration {...duration} playlist items={p.items}/></b></div>}
          {(scope==='playlist'||i?.kind==='video')&&<fieldset className="ed-volume" disabled={disabled} style={{'--fill':Math.round(100*(scope==='media'?i!.mediaGain:p.masterVolume))+'%'} as CSSProperties}><div><span>{t(scope==='media'?'Media gain':'Playlist volume')}</span>
            {scope==='playlist'&&<Tool label={t(p.masterVolume?'Mute playlist':'Restore playlist volume')} glyph={p.masterVolume?'sound':'mute'} iconOnly disabled={props.masterBusy(p.id)} run={()=>props.onMasterToggle(p.id)}/>}</div>
            <InspectorPercent key={target.id} value={scope==='media'?i!.mediaGain:p.masterVolume} label={scope==='media'?'Media gain':'Playlist volume'} onValue={editGain} commit="live" readOnly={disabled}/></fieldset>}
          <Tool label={t('Edit properties')} glyph="settings" className="ed-properties" disabled={disabled} run={button=>{
            opener.current=button;setProperties({playlistId:p.id,itemId:scope==='media'?i!.id:undefined});
          }}/></>:
          <p className="ed-hint">{t(p?'Select a media frame to inspect its settings.':'Create a playlist to begin.')}</p>}
      </section></aside><IndexDivider min={grid ? 264 : verticalStrip ? 174 : 158} maxFraction={verticalStrip ? .24 : .44} onWidth={setIndexWidth}/>
      <div className="ed-work">{props.monitor(focused,()=>setFocused(!focused),locate)}</div>
      <section className="ed-sequence">
        <div className="ed-seq-head">
          <div className="ed-seq-name"><FIcon name={grid?'grid':'film'}/><h2>{t(filter?'Results':grid?'Overview':'Sequence')}</h2>
            {p&&!filter&&<span className="ed-seq-list" title={p.alias}>{p.alias}</span>}<small>{pad(frames.length)}</small></div>
          <div className="ed-seq-actions">
            {!grid&&<Tool glyph="search" label={t('Search project')+' · Ctrl+F'} iconOnly run={openSearch}/>}
            <div className="ed-switch">
              <Tool glyph="strip" label={t('Filmstrip')} pressed={!grid} run={()=>{setQuery('');setGrid(false)}}/>
              <Tool glyph="grid" label={t('Overview')} pressed={grid} run={()=>setGrid(true)}/>
            </div>
            {p&&!filter&&<Policy key={p.id} scope="playlist" label="Playlist Item sequence policy" value={p.itemMode} disabled={disabled} onChange={v=>props.onMode(p.id,v)}/>}
            {!filter&&<Tool glyph="plus" label={t('Add Media')} run={()=>p&&props.onAddMedia(p.id)} disabled={!p||disabled}/>}
          </div>
        </div>
        {grid&&<div className="ed-find">
          <label><FIcon name="search"/><input type="search" ref={search} placeholder={t('Search project by name or filename')} aria-label={t('Search project')} value={query}
            onChange={e=>{setQuery(e.target.value);strip.current?.scrollTo(0,0)}}
            onKeyDown={e=>{
              if(e.key==='Enter'&&!e.nativeEvent.isComposing){
                e.preventDefault();
                const first=strip.current?.querySelector<HTMLButtonElement>('.ed-card-pick');
                first?.focus();first?.click();
              }
            }}/>{!query&&<kbd>Ctrl F</kbd>}</label>
          <span>{t(filter?'Esc to clear search':'Drag to reorder · Double-click to play')}</span>
          <div className="ed-zoom" title={t('Thumbnail size')}>
            <FIcon name="grid" size={12}/><input type="range" min={116} max={320} step={4} aria-label={t('Thumbnail size')}
              value={tileSize} onChange={e=>setTileSize(e.currentTarget.valueAsNumber)}/><FIcon name="grid" size={19}/>
          </div>
        </div>}
        <div className="ed-filmstrip" ref={strip} style={{'--tile-size':tileSize+'px'} as CSSProperties} aria-label={t(filter?'Results':'Selected Playlist Items')}>
          {frames.length?frames:<div className="ed-blank"><FIcon name={filter?'search':'film'}/>
            <p>{t(filter?'No matching media in this project.':p?'Add images or videos to this playlist.':lists.length?'Select a playlist to see its media.':'Create your first playlist to add media.')}</p></div>}
        </div>
      </section></div>
  </main><footer className="ed-footer"><i/>{t(facts.healthy?'Deployed':facts.retained?'Cleanup required':'Preview only')}<span>·</span><span title={display}>{display}</span><FieldworkIdentify onClick={props.onIdentify} disabled={!props.viewAllowed||!facts.canIdentify}>{t('Identify')}</FieldworkIdentify></footer>
  {view&&<FieldworkPanel kind="view" previewSurface={props.previewSurface} title={t('View')} onClose={()=>setView(false)}><div className="ed-options">
    <label><span>{t('Highlight Canvas Boundary')}</span><input disabled={!props.viewAllowed} type="checkbox" checked={snapshot.preferences.highlight} onChange={e=>props.onBoundary(e.target.checked)}/></label>
    <label>{t('Desktop Background')}<select disabled={!props.viewAllowed} value={snapshot.preferences.background} onChange={e=>props.onBackground(e.target.value as 'cover'|'reveal')}><option value="cover">{t('Cover Entire Desktop Background')}</option><option value="reveal">{t('Reveal Wallpaper in Uncovered Areas')}</option></select></label>
    <div className="ed-pref-actions">
      <Tool label={t('Reset Layout')} glyph="settings" run={reset}/></div></div></FieldworkPanel>}
  {properties&&editingPlaylist&&(!properties.itemId||editingItem)&&
    <FieldworkPanel kind={editingItem?'media':'playlist'} previewSurface={props.previewSurface} title={t(editingItem?'Media properties':'Playlist properties')} name={editingItem?.alias??editingPlaylist.alias}
      playlist={editingItem?editingPlaylist.alias:undefined} onClose={()=>{setProperties(null);opener.current?.focus({preventScroll:true});}}>
      <fieldset className="ed-property-fields inspector-phase-b" disabled={disabled}>{editingItem?
        <ItemFields key={editingItem.id} item={editingItem} playlistId={editingPlaylist.id} mock={model}/>:
        <PlaylistFields key={editingPlaylist.id} playlist={editingPlaylist} mock={model}/>}</fieldset>
    </FieldworkPanel>}
  </>;
}
