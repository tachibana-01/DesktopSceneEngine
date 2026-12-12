import {useLayoutEffect, useRef, type MouseEvent, type PointerEvent} from 'react';
import {usePointerDragCapture} from './usePointerDragCapture';

type Drag = {
  button:HTMLButtonElement; list:HTMLElement; from:number; startX:number; startY:number;
  x:number; y:number; offset:number; label?:HTMLElement; marker?:HTMLElement; scroll?:number;
};

// The composition host forwards pointer input, not Windows OLE drops.
export function useSequenceOrder(axis:'horizontal'|'vertical', move:(id:string,offset:number)=>void) {
  const capture=usePointerDragCapture<HTMLButtonElement>();
  const current=useRef<Drag|null>(null), moved=useRef(false);
  function clear(){
    const d=current.current;
    if(!d)return;
    if(d.scroll)cancelAnimationFrame(d.scroll);
    if(d.marker)delete d.marker.dataset.insert;
    d.label?.remove();
    d.list.classList.remove('ed-sorting');
    current.current=null;
    capture.end();
  }
  useLayoutEffect(()=>clear,[]);

  function update(d:Drag){
    const {x,y,list}=d;
    const hit=document.elementFromPoint(x,y);
    let row=hit?.closest<HTMLElement>('[data-entity-id]');
    // Leave the gap between cards available as an insertion target.
    if(hit===list && list.classList.contains('ed-filmstrip')){
      const dx=axis==='horizontal'?12:0, dy=axis==='vertical'?12:0;
      row=document.elementFromPoint(x-dx,y-dy)?.closest<HTMLElement>('[data-entity-id]')
        ??document.elementFromPoint(x+dx,y+dy)?.closest<HTMLElement>('[data-entity-id]');
    }
    d.offset=0;
    if(d.marker)delete d.marker.dataset.insert;
    if(row?.parentElement!==list)return;
    const rect=row.getBoundingClientRect();
    const after=axis==='horizontal'?x>rect.left+rect.width/2:y>rect.top+rect.height/2;
    const slot=Array.prototype.indexOf.call(list.children,row)+Number(after);
    d.offset=slot-d.from-Number(slot>d.from);
    d.marker=row;
    if(d.offset)row.dataset.insert=after?'after':'before';

    const bounds=list.getBoundingClientRect(), vertical=list.scrollHeight>list.clientHeight;
    const step=vertical ? (y<bounds.top+24?-9:y>bounds.bottom-24?9:0)
      : (x<bounds.left+24?-9:x>bounds.right-24?9:0);
    if(step){
      const prop=vertical?'scrollTop':'scrollLeft', before=list[prop];
      list[prop]+=step;
      if(list[prop]!==before)d.scroll=requestAnimationFrame(()=>update(d));
    }
  }
  return (id:string,from:number)=>({
    onPointerDown(e:PointerEvent<HTMLButtonElement>){
      if(!capture.start(e))return;
      const button=e.currentTarget, list=button.parentElement!.parentElement!;
      moved.current=false;
      current.current={button,list,from,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,offset:0};
    },
    onPointerMove(e:PointerEvent<HTMLButtonElement>){
      if(!capture.owns(e))return;
      const d=current.current!;
      d.x=e.clientX;d.y=e.clientY;
      if(!d.label){
        if(Math.hypot(d.x-d.startX,d.y-d.startY)<6)return;
        moved.current=true;
        d.list.classList.add('ed-sorting');
        d.label=document.createElement('div');
        d.label.className='ed-sort-label';
        d.label.textContent=d.button.querySelector('.entity-alias')!.textContent;
        document.body.append(d.label);
      }
      d.label.style.transform='translate('+Math.min(d.x+12,innerWidth-d.label.offsetWidth-6)+'px,'+(d.y+12)+'px)';
      if(d.scroll)cancelAnimationFrame(d.scroll);
      update(d);
    },
    onPointerUp(e:PointerEvent<HTMLButtonElement>){
      if(!capture.owns(e))return;
      const {offset}=current.current!;
      clear();
      if(offset)move(id,offset);
    },
    onPointerCancel:clear,onLostPointerCapture:clear,
    onKeyDownCapture(e:React.KeyboardEvent){
      if(e.key==='Escape'&&current.current){e.preventDefault();clear();}
    },
    onClickCapture(e:MouseEvent){
      if(moved.current && e.detail){e.stopPropagation();moved.current=false;}
    },
  });
}
