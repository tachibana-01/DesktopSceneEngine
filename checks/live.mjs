import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
export async function until(label,fn,ms=10000) {
 const start=Date.now(); while(Date.now()-start<ms) {const v=await fn(); if(v)return v; await delay(80);}
 throw Error(label+' timed out');
}
export async function connect(role) {
 const port=process.env.DSEF_CHECK_PORT || 16473;
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const page=pages.find(p=>p.type==='page'&&(role==='launcher'?p.url.startsWith('https://launcher.dse.local'):new URL(p.url).searchParams.get('view')===role));
 if(!page)throw Error('No '+role+' page');
 const url=new URL(page.url), ws=new WebSocket(page.webSocketDebuggerUrl);
 await once(ws,'open');
 let seq=0;const pending=new Map();
 ws.onmessage=e=>{const msg=JSON.parse(e.data);if(pending.has(msg.id)){pending.get(msg.id)(msg); pending.delete(msg.id);}};
 async function cdp(method,params={}){const id=++seq;const response=new Promise(r=>pending.set(id,r));ws.send(JSON.stringify({id,method,params}));const answer=await response;if(answer.error)throw Error(answer.error.message);return answer.result;}
 async function js(expression){const ret=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(ret.exceptionDetails)throw Error(ret.exceptionDetails.exception?.description??ret.exceptionDetails.text);return ret.result.value;}
 async function wire(type,payload={}){const msg={kind:'command',version:1,requestId:'fieldwork_'+randomUUID(),type,payload,generation:url.searchParams.get('generation')};if(role!=='launcher')msg.sessionIncarnation=url.searchParams.get('session');const res=await js(`new Promise(resolve=>{const m=${JSON.stringify(msg)},b=chrome.webview,fn=e=>{if(e.data.requestId===m.requestId){b.removeEventListener('message',fn);resolve(e.data);}};b.addEventListener('message',fn);b.postMessage(m);})`);if(!res.ok)throw Error(JSON.stringify(res));return res.payload;}
 const click = selector => until('enabled '+selector, () => js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)return false;e.click();return true})()`));
 return {js,cdp,wire,click,close:()=>ws.close()};
}
