import {useLayoutEffect,useRef,type ReactNode,type RefObject} from 'react';
import {useSessionText} from './sessionLanguage';
import {usePointerDragCapture} from './usePointerDragCapture';
import {useNativePreviewOverlay} from './NativePreviewOverlayScope';

function placePanel(panel:HTMLElement,left:number,top:number) {
  const area=panel.parentElement!;
  panel.style.setProperty('--panel-x',Math.max(0,Math.min(left,area.clientWidth-panel.offsetWidth))+'px');
  panel.style.setProperty('--panel-y',Math.max(0,Math.min(top,area.clientHeight-panel.offsetHeight))+'px');
}

export function FieldworkPanel({title, name, playlist, kind, initialFocus, previewSurface, children, onClose}:{
  title:string; name?:string; playlist?:string; kind:'view'|'rename'|'media'|'playlist'; initialFocus?:string; previewSurface:RefObject<HTMLDivElement|null>; children:ReactNode; onClose:()=>void;
}) {
  const t=useSessionText(), overlay=useNativePreviewOverlay('floating');
  const panel=useRef<HTMLElement>(null), drag=usePointerDragCapture<HTMLDivElement>();
  const offset=useRef({x:0,y:0});
  useLayoutEffect(()=>{
    const element=panel.current!, area=element.parentElement!, bounds=area.getBoundingClientRect();
    const targetArea=area.parentElement!.querySelector('.ed-grid .ed-sequence')??previewSurface.current!;
    const preview=targetArea.getBoundingClientRect();
    placePanel(element,preview.left-bounds.left+(preview.width-element.offsetWidth)/2,
      preview.top-bounds.top+(preview.height-element.offsetHeight)/2);
    const target=initialFocus ? element.querySelector<HTMLElement>(initialFocus) : element;
    target?.focus({preventScroll:true});
    if(target instanceof HTMLInputElement)target.select();
    // Keep the user's chosen origin unless a window resize or newly visible field pushes the tool outside Main.
    const keepInBounds=new ResizeObserver(()=>placePanel(element,element.offsetLeft,element.offsetTop));
    keepInBounds.observe(area);keepInBounds.observe(element);
    return ()=>keepInBounds.disconnect();
  },[previewSurface,initialFocus]);
  function raise(){
    const layer=panel.current!.parentElement!;
    layer.parentElement!.querySelector('.ed-property-layer[data-front]')?.removeAttribute('data-front');
    layer.dataset.front='';
  }
  return <div className="ed-property-layer"><section role="dialog" aria-modal="false" aria-label={name ? title+' · '+name : title}
    tabIndex={-1} ref={panel} className="ed-property-panel" data-property-kind={kind} data-native-preview-overlay={overlay}
    onFocusCapture={raise} onPointerDownCapture={raise}
    onKeyDown={event=>{if(event.key==='Escape'&&!(event.target as Element).closest('dialog[open]')){event.preventDefault();onClose();}}}>
    <header><div className="ed-property-grip" onPointerDown={event=>{
      if(!drag.start(event))return;
      const element=panel.current!;
      offset.current={x:event.clientX-element.offsetLeft,y:event.clientY-element.offsetTop};
      event.preventDefault();
      if(!element.contains(document.activeElement))element.focus({preventScroll:true});
    }} onPointerMove={event=>{
      if(drag.owns(event))placePanel(panel.current!,event.clientX-offset.current.x,event.clientY-offset.current.y);
    }} onPointerUp={event=>{if(drag.owns(event))drag.end();}} onLostPointerCapture={drag.end} onPointerCancel={drag.end}>
      {name&&<small>{title}</small>}<div className="ed-property-heading"><h2 title={name}>{name??title}</h2>{playlist&&<span title={playlist}>{playlist}</span>}</div>
    </div><button type="button" data-dialog-close className="session-dialog-close" aria-label={t('Close %1').replace('%1',()=>title)} onClick={onClose}>×</button></header>
    <div className="ed-property-body">{children}</div>
  </section></div>;
}
