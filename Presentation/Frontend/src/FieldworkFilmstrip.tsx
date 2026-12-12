import {useEffect, useState, useRef, useSyncExternalStore, type CSSProperties} from 'react';
import type {SessionItem} from './sessionTypes';
import type {SessionTransport} from './ProductionSessionFacade';
import {useSessionText} from './sessionLanguage';
import {formatRuntimeTime} from './sessionTime';

type Frame = {src: string; duration: number};
const generation = new URLSearchParams(location.search).get('generation');
const bridge = (window as Window & {chrome?: {webview?: SessionTransport}}).chrome?.webview;
const frames = new Map<string, Frame | Promise<Frame>>();
const frameKey = (item: SessionItem) => item.kind + ':' + item.source;
const durationListeners = new Set<() => void>();
function subscribeDuration(notify: () => void) {
  durationListeners.add(notify);
  return () => { durationListeners.delete(notify); };
}

const waiters = new Map<string, (value: Frame) => void>();
let currentDocument = '';
bridge?.addEventListener('message', event => {
  const packet = event.data as {kind?: string; document?: string; itemId?: string; jpeg?: string; duration?: number};
  if (packet?.kind !== 'filmstrip-thumbnail' || packet.document !== currentDocument || !packet.itemId) return;
  const ready = waiters.get(packet.itemId);
  if (!ready) return;
  waiters.delete(packet.itemId);
  ready({src: packet.jpeg ? 'data:image/jpeg;base64,' + packet.jpeg : '', duration: packet.duration || 0});
});

function load(document: string, item: SessionItem) {
  if (currentDocument !== document) {
    frames.clear();
    waiters.clear();
    currentDocument = document;
  }
  // Copies of the same source share one read, including while it is still in flight.
  const key = frameKey(item);
  let result = frames.get(key);
  if (!result) {
    result = new Promise<Frame>(resolve => {
      waiters.set(item.id, frame => {
        frames.set(key, frame);
        resolve(frame);
        if (frame.duration) durationListeners.forEach(notify => notify());
      });
      bridge?.postMessage({kind: 'filmstrip-thumbnail', generation, document, itemId: item.id});
    });
    frames.set(key, result);
  }
  return Promise.resolve(result);
}

// Observe only thumbnails already requested by the filmstrip, including lazy arrivals.
export function FilmstripDuration({documentId, items, activeId, activeSeconds, playlist = false}: {
  documentId: string; items: readonly SessionItem[]; activeId: string | null; activeSeconds?: number; playlist?: boolean;
}) {
  const t = useSessionText();
  const label = useSyncExternalStore(subscribeDuration, () => {
    let total = 0, partial = false;
    for (const item of items) {
      if (playlist && !item.enabled) continue;
      if (item.kind === 'image') {
        total += item.duration;
        continue;
      }
      const frame = documentId === currentDocument ? frames.get(frameKey(item)) : undefined;
      const seconds = (frame && 'duration' in frame && frame.duration) || (item.id === activeId && activeSeconds);
      if (seconds) total += playlist ? seconds / item.rate : seconds;
      else partial = true;
    }
    return total ? formatRuntimeTime(total) + (partial ? '+' : '') : '—';
  });
  return label.endsWith('+') ? <span title={t('Some video durations are unknown. Only known durations are included.')}>{label}</span> : label;
}

// Use the filmstrip's existing poster, even when another playlist is being edited.
export function PreviewLight({item, documentId, width}: {item:SessionItem;documentId:string;width:number}) {
  const [src,setSrc]=useState('');
  useEffect(()=>{
    let active=true;
    void load(documentId,item).then(frame=>{if(active)setSrc(frame.src);});
    return ()=>{active=false;};
  },[documentId,item.id,item.source]);
  return src ? <div className="ed-light" aria-hidden="true" data-media-kind={item.kind}
    style={{'--light-width':width+'px',opacity:Math.min(1,width/65)} as CSSProperties}>
    <div><img src={src} alt=""/></div>
    <div><img src={src} alt=""/></div>
  </div> : null;
}

export function FilmstripPhoto({item, documentId, ordinal, active, metadata = false}: {
  item: SessionItem; documentId: string; ordinal?: string; active?: boolean; metadata?: boolean;
}) {
  const t = useSessionText();
  const ref = useRef<HTMLSpanElement>(null);
  const [frame, setFrame] = useState<Frame|null>(null);
  useEffect(() => {
    let disposed = false;
    setFrame(null);
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      void load(documentId, item).then(value => { if (!disposed) setFrame(value); });
    }, {rootMargin: '128px'});
    if (ref.current) observer.observe(ref.current);
    return () => { disposed = true; observer.disconnect(); };
  }, [documentId, item.id, item.source]);
  const seconds = item.kind === 'image' ? item.duration : frame?.duration;
  const suffix = metadata && item.alias.length > 32 ? item.alias.match(/([_.-]v\d+)?\.[a-z\d]{2,5}$/i) : null;
  return <><span className="ed-photo" data-media-kind={item.kind} ref={ref}>
    {frame?.src ? <img src={frame.src} alt="" draggable={false}/> :
      <svg viewBox="0 0 24 24" className="ed-source-icon" aria-hidden="true" fill="none" stroke="currentColor"><rect x="2.5" y="4" width="19" height="16" rx="2"/>{item.kind === 'video' ? <path d="m10 8 6 4-6 4z"/> : <><path d="m3 17 6-7 5 6 3-3 4 4"/><circle cx="16.5" cy="8.5" r="1"/></>}</svg>}
    {ordinal && <span className="ed-frame-id">{ordinal}</span>}
    {active && <span className="ed-cue-dot" title={t('Active')} aria-label={t('Active')}/>}
  </span>{metadata && <><strong className={'entity-alias'+(suffix?' ed-filename':'')}>{suffix?
    <><span>{item.alias.slice(0,suffix.index)}</span><span>{suffix[0]}</span></>:item.alias}</strong>
    <small>{t(item.kind === 'image' ? 'Image' : 'Video')}{seconds ? ' · ' + formatRuntimeTime(seconds) : ''}{!item.enabled ? ' · ' + t('Disabled') : ''}</small></>}</>;
}
