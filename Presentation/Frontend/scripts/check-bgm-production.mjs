import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {launcherRenderModule} from './launcher-render-module.mjs';
import {transformSync} from 'rolldown/utils';
import {fixtureAudioEffects} from './session-readonly-fixture.mjs';
import {BgmScalarReplies,ProductionBgmFacade,isBgmSnapshot,isBgmHeader,isBgmAuthoredResult,isBgmRuntimeResult} from '../src/ProductionBgmFacade.ts';

const ids=Array.from({length:12},(_,i)=>`0000000${i.toString(16)}-1111-4222-8333-444444444444`);
const [generation,incarnation,permit,documentIncarnation,playlistId,itemId,a,b,otherItem,otherPermit]=ids;
const track=(id,volume=1)=>({id,alias:id===a?'Missing A':'Current B',source:'C:/owned/duplicate.wav',volume});
const queue=()=>({enabled:true,mode:'list-loop',volume:0.7,tracks:[track(a,0.2),track(b,0.8)]});
const snapshot=()=>({permit,documentIncarnation,playlist:{id:playlistId,alias:'Native Playlist'},items:[{id:itemId,alias:'Image A'},{id:otherItem,alias:'Video B'}],selectedItemId:itemId,playlistQueue:queue(),itemQueue:queue(),revision:'10',dirty:false,language:'en',busy:false,pending:null,lastImport:null});
const runtime=()=>({status:'ready',reason:'none',state:{scope:'playlist',playlistId,itemId:null,activePlaylistId:playlistId,activeItemId:itemId,playbackState:'paused',active:true,exists:true,phase:'playing',currentTrackId:b,switchEligible:true,lastFailedAttempt:{trackId:a,stage:'source-open',code:'open-failure'}}});
const result=()=>({status:'applied',playlistId,itemId:null,token:null,authored:'committed',revision:'11',dirty:true,runtime:'synchronized',positionRestore:'not-required',warnings:[],sources:[],bgmTarget:{scope:'playlist',playlistId},bgmSources:[],bgmReadback:{queueVolume:0.25}});
const header=()=>({revision:'10',dirty:false,language:'en',playlistAlias:'Native Playlist',busy:false,pending:null,lastImportToken:null});
const checks=[];
const audioState={...fixtureAudioEffects(),documentIncarnation};
async function flush(){for(let i=0;i<8;i++)await Promise.resolve();}
async function check(name,fn){try{await fn();checks.push({name,pass:true});}catch(error){checks.push({name,pass:false,error:error.stack});}}
function transport(){const listeners=new Set(),retired=[];return{sent:[],listeners,postMessage(message){if(message.type==='NegotiateAudioEffects'){assert.deepEqual(message.payload,{version:1});queueMicrotask(()=>this.receive(reply(message,audioState)));return;}this.sent.push(message);},addEventListener(_,listener){listeners.add(listener);},removeEventListener(_,listener){listeners.delete(listener);retired.push(listener);},receive(data){for(const f of listeners)f({data});},late(data){for(const f of retired)f({data});}};}
const reply=(command,payload,patch={})=>({kind:'result',version:1,requestId:command.requestId,type:command.type,generation,sessionIncarnation:incarnation,ok:true,payload,...patch});
const event=(type,payload,patch={})=>({kind:'event',version:1,type,generation,sessionIncarnation:incarnation,payload,...patch});
await check('Scoped native snapshot validates both queues and exact child identities',()=>{assert(isBgmSnapshot(snapshot()));const empty=snapshot();empty.items=[];empty.selectedItemId=null;empty.itemQueue=null;empty.playlistQueue.tracks=[];assert(isBgmSnapshot(empty));});
await check('No fixture or inferred authority enters strict hydration',()=>{for(const change of[v=>v.permit='invented',v=>v.documentIncarnation=null,v=>v.items.push(v.items[0]),v=>v.selectedItemId=otherPermit,v=>v.playlistQueue.tracks.push(v.playlistQueue.tracks[0]),v=>v.playlistQueue.volume=2,v=>v.playlistQueue.mode='random',v=>v.fakeCurrent=a,v=>v.playlistQueue.tracks[0].seconds=123]){const v=snapshot();change(v);assert.equal(isBgmSnapshot(v),false);}});
await check('Runtime Current B and failure A remain independent native facts',()=>{assert(isBgmRuntimeResult(runtime()));const npt=runtime();Object.assign(npt.state,{phase:'no-playable-track',currentTrackId:null,switchEligible:false});assert(isBgmRuntimeResult(npt));const inactive=runtime();Object.assign(inactive.state,{active:false,exists:false,phase:null,currentTrackId:null,switchEligible:false,lastFailedAttempt:null});assert(isBgmRuntimeResult(inactive));const unknown=runtime();unknown.state.time=5;assert(!isBgmRuntimeResult(unknown));});
await check('Typed authored scalar result permits rejection and runtime warning without rollback',()=>{assert(isBgmAuthoredResult(result()));for(const status of['revoked-permit','wrong-document','track-not-found','busy']){const r=result();Object.assign(r,{status,authored:'rejected'});assert(isBgmAuthoredResult(r));}const failed=result();failed.runtime='failed';failed.warnings=[{code:'bgm-config-sync-failed',message:'Committed; runtime failed'}];assert(isBgmAuthoredResult(failed));const r=result();r.bgmReadback.queueVolume=2;assert(!isBgmAuthoredResult(r));});
await check('Native header is revision/dirty/language/invalidation only',()=>{assert(isBgmHeader(header()));const v=header();v.currentTrackId=a;assert(!isBgmHeader(v));});
await check('Opening native context sends no permit issuance or playback command',async()=>{const bridge=transport(),f=new ProductionBgmFacade(bridge,generation,incarnation);assert.equal(bridge.sent.length,0);const p=f.open(playlistId);const command=bridge.sent.at(-1);assert.equal(command.type,'OpenBackgroundMusicEditor');assert.deepEqual(command.payload,{playlistId});bridge.receive(reply(command,{status:'opened',message:''}));assert.deepEqual(await p,{status:'opened',message:''});f.dispose();assert.equal(bridge.listeners.size,0);});
await check('Peer scoped read and authored commands carry exact native-issued context',async()=>{const bridge=transport(),f=new ProductionBgmFacade(bridge,generation,incarnation);let p=f.read(itemId);await flush();let command=bridge.sent.at(-1);assert.deepEqual(command.payload,{itemId});bridge.receive(reply(command,snapshot()));await p;const target={permit,scope:'item',playlistId,itemId};p=f.edit(target,{type:'BgmSetTrackVolume',trackId:a,value:0.2});await flush();command=bridge.sent.at(-1);assert.deepEqual(command.audioEffects,{version:1,documentIncarnation});assert.deepEqual(command.payload,{...target,trackId:a,value:0.2});bridge.receive(reply(command,result()));await p;f.dispose();});
await check('Late and stale events cannot publish after page disposal',async()=>{const bridge=transport(),f=new ProductionBgmFacade(bridge,generation,incarnation);let facts=0;f.subscribeRuntime(()=>facts++);bridge.receive(event('BgmRuntimeChanged',runtime(),{generation:otherPermit}));assert.equal(facts,0);bridge.receive(event('BgmRuntimeChanged',runtime()));assert.equal(facts,1);f.dispose();bridge.late(event('BgmRuntimeChanged',runtime()));assert.equal(facts,1);await assert.rejects(f.read(null));});
await check('Malformed native result rejects, never becomes a fallback queue',async()=>{const bridge=transport(),f=new ProductionBgmFacade(bridge,generation,incarnation);const p=f.read(null);await flush();const command=bridge.sent.at(-1);bridge.receive(reply(command,{...snapshot(),fixture:true}));await assert.rejects(p,/Invalid native BGM projection/);f.dispose();});
await check('Reload facade construction hydrates only; no edit or Use replay',async()=>{const bridge=transport(),f=new ProductionBgmFacade(bridge,generation,incarnation);const read=f.read(null);await flush();bridge.receive(reply(bridge.sent.at(-1),snapshot()));await read;f.dispose();const next=new ProductionBgmFacade(bridge,otherPermit,incarnation);assert.deepEqual(bridge.sent.map(v=>v.type),['GetBgmEditorSnapshot']);next.dispose();});
await check('Out-of-order scalar replies cannot roll back a newer native value',()=>{const replies=new BgmScalarReplies(),first=replies.next('track-a'),second=replies.next('track-a');assert.equal(replies.accepts('track-a',first,'11','10'),false);assert.equal(replies.accepts('track-a',second,'12','10'),true);assert.equal(replies.accepts('track-a',first,'11','10'),false);const next=replies.next('track-a');assert.equal(replies.accepts('track-a',next,'11','10'),false);});
await check('Unrelated scalar keys remain independent while full hydration fences old values',()=>{const replies=new BgmScalarReplies(),aRequest=replies.next('track-a'),bRequest=replies.next('track-b');assert(replies.accepts('track-b',bRequest,'12','10'));assert(replies.accepts('track-a',aRequest,'11','10'));const fresh=replies.next('track-a');assert.equal(replies.accepts('track-a',fresh,'12','13'),false);});
await check('Production import graph excludes all BGM fixture authority',()=>{const root=fileURLToPath(new URL('../src/',import.meta.url)),seen=new Set();function walk(file){if(seen.has(file))return;seen.add(file);assert(!/(?:backgroundMusicState|PrototypeBackgroundMusicShell|PrototypeApp)\.(?:ts|tsx)$/.test(file),file);const source=fs.readFileSync(file,'utf8');assert(!/ALL PROJECTS|TRIAL PROJECT|New-Track-/.test(source),file);for(const m of source.matchAll(/(?:^|\n)import(?!\s+type\b)[^;]*?from\s*['"](\.[^'"]+)['"]/g)){const base=path.resolve(path.dirname(file),m[1]),dependency=[base,base+'.ts',base+'.tsx'].find(p=>fs.existsSync(p)&&!p.endsWith('.css'));if(dependency)walk(dependency);}}walk(path.join(root,'ProductionBackgroundMusicShell.tsx'));});
await check('DSEF Music entry always renders the production frontend',()=>{
  const main=fs.readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(main,/PrototypeApp|PrototypeBackgroundMusicShell/);
  assert.match(main,/mode === 'production' && view === 'background-music'/);
  assert.match(main,/return <ProductionBackgroundMusicShell \/>/);
});
const cache=new URL('../node_modules/.cache/current-contract/bgm/',import.meta.url);
const view=await import(launcherRenderModule(new URL('../src/BackgroundMusicShell.tsx',import.meta.url),cache).href);
const language=await import(launcherRenderModule(new URL('../src/sessionLanguage.tsx',import.meta.url),cache).href);
const noop=async()=>{};
const render=(lang='en',r=runtime().state)=>renderToStaticMarkup(React.createElement(language.SessionLanguageProvider,{language:lang},React.createElement(view.BackgroundMusicShell,{snapshot:{...snapshot(),language:lang},playlistRuntime:r,itemRuntime:{...r,scope:'item',itemId},playlistSelection:a,itemSelection:null,onSelect(){},onItem(){},onEdit:noop,onUse:noop,notice:'',unavailable:false})));
await check('Two live source monitors and queue tabs expose authored controls independently',()=>{
  const html=render();
  for(const scope of ['playlist','item']){
    assert(html.includes(`data-bgm-monitor="${scope}"`),scope+' source');
    assert(html.includes(`data-bgm-scope-tab="${scope}"`),scope+' editor');
  }
  for(const name of ['enabled','mode','queue-volume','track-volume','use','add','remove','move-up','move-down'])
    assert(html.includes(`data-bgm-control="${name}"`),name);
  assert(!/ALL PROJECTS|TRIAL PROJECT|\b\d+:\d\d\b|visual prototype only/.test(html));
});
await check('Current B and failed A both render without converting queue to Error',()=>{const html=render();assert.match(html,new RegExp(`data-track-id="${b}" data-selected="false" data-current="true"`));assert.match(html,new RegExp(`data-track-id="${a}" data-selected="true" data-current="false" data-failed="true"`));assert(html.includes('Failed attempt'));assert(html.includes('Paused'));});
await check('Runtime status differentiates inactive, disabled, Starting, Waiting, NPT and empty',()=>{const q=queue(),r=runtime().state;assert.equal(view.bgmStatus(q,{...r,active:false}),'Not running');assert.equal(view.bgmStatus({...q,enabled:false},r),'Disabled');assert.equal(view.bgmStatus(q,{...r,phase:'pending-start'}),'Starting');assert.equal(view.bgmStatus(q,{...r,phase:'waiting-for-executor'}),'Waiting');assert.equal(view.bgmStatus(q,{...r,phase:'no-playable-track',currentTrackId:null}),'No playable track');assert.equal(view.bgmStatus({...q,tracks:[]},{...r,phase:'silent-empty-queue',currentTrackId:null}),'Empty queue');});
await check('Committed Session language translates production controls and two scopes',()=>{const html=render('zh_CN');for(const text of['背景音乐','播放列表全局背景音乐','项目背景音乐','队列音量','曲目音量','添加音乐','最近失败尝试'])assert(html.includes(text),text);assert(!html.includes('TRIAL PROJECT'));});
await check('Volume presentation keeps pointer/input draft and pending responses do not disable drag',()=>{const source=fs.readFileSync(new URL('../src/BackgroundMusicShell.tsx',import.meta.url),'utf8');assert.match(source,/onPointerDown/);assert.match(source,/request===pending\.current/);assert.match(source,/value=\{shown\}/);assert.match(source,/disabled=\{disabled\}/);assert(!source.includes('disabled={pending'));});

// Execute the actual adapter's effect/request closures with a minimal hook
// lifecycle. This is a transport/state unit check, not a DOM/native substitute;
// actual production COM independently qualifies the same recovery path.
const adapterSource=new URL('../src/ProductionBackgroundMusicShell.tsx',import.meta.url);
const adapterCode=transformSync(fileURLToPath(adapterSource),fs.readFileSync(adapterSource,'utf8'));
assert.equal(adapterCode.errors.length,0);
const instrumented=adapterCode.code
  .replace(/import\s*\{[^}]+\}\s*from\s*["']react["'];?/,"const useState=(v)=>globalThis.__c4AdapterHooks.useState(v),useRef=(v)=>globalThis.__c4AdapterHooks.useRef(v),useEffect=(f,d)=>globalThis.__c4AdapterHooks.useEffect(f,d);")
  .replace(/import\s*\{[^}]+\}\s*from\s*["']\.\/BackgroundMusicShell["'];?/,"const BackgroundMusicShell=()=>null;")
  .replace(/import\s*\{[^}]+\}\s*from\s*["']\.\/ProductTitleBar\.tsx["'];?/,"const ProductTitleBar=()=>null;")
  .replace(/import\s*\{[^}]+\}\s*from\s*["']\.\/sessionLanguage["'];?/,"const SessionLanguageProvider=()=>null,translateSession=(_language,text)=>text;")
  // These adapter closure assertions do not render a native product host.
  .replace(/import\s*\{[^}]+\}\s*from\s*["']\.\/productWindowHost\.ts["'];?/,"const useProductPresentation=()=>{};")
  .replace(/from\s*["'](\.\/[^"']+\.ts)["']/g,(_match,dependency)=>'from '+JSON.stringify(new URL(dependency,adapterSource).href));
const instrumentedPath=new URL('ProductionBgmAdapterHarness.mjs',cache);fs.writeFileSync(instrumentedPath,instrumented);
const adapter=await import(instrumentedPath.href);
async function adapterPage(){
  const bridge=transport(),slots=[],effects=[];let cursor=0,output;
  const savedWindow=globalThis.window,savedDocument=globalThis.document;
  globalThis.window={location:{search:`?mode=production&view=background-music&generation=${generation}&session=${incarnation}`},chrome:{webview:bridge}};
  globalThis.document={title:''};
  const hooks={
    useState(initial){const n=cursor++;if(!slots[n])slots[n]={value:typeof initial==='function'?initial():initial};return[slots[n].value,value=>{slots[n].value=typeof value==='function'?value(slots[n].value):value;}];},
    useRef(initial){const n=cursor++;if(!slots[n])slots[n]={current:initial};return slots[n];},
    useEffect(fn,deps){const n=cursor++,previous=slots[n];if(previous&&deps&&deps.length===previous.deps?.length&&deps.every((d,i)=>Object.is(d,previous.deps[i])))return;effects.push(()=>{previous?.cleanup?.();slots[n]={deps,cleanup:fn()};});}
  };
  function render(){globalThis.__c4AdapterHooks=hooks;cursor=0;output=adapter.ProductionBackgroundMusicShell();while(effects.length)effects.shift()();return output;}
  render();await flush();
  return{bridge,render,get view(){const children=Array.isArray(output.props.children)?output.props.children:[output.props.children];return children.find(child=>child?.props?.snapshot)?.props??output.props;},async flush(){for(let i=0;i<8;i++)await Promise.resolve();render();},dispose(){for(const slot of slots)slot?.cleanup?.();globalThis.window=savedWindow;globalThis.document=savedDocument;delete globalThis.__c4AdapterHooks;}};
}
async function rejectedRuntimePage(){const page=await adapterPage(),value=snapshot();value.busy=true;page.bridge.receive(reply(page.bridge.sent.at(-1),value));await page.flush();const runtimeReads=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState');assert.equal(runtimeReads.length,2,'Both exact scopes attempt native hydration');for(const command of runtimeReads)page.bridge.receive(reply(command,{status:'rejected',reason:'unavailable',state:null}));await page.flush();return page;}
await check('Rejected runtime hydration is unavailable rather than endless Loading/empty success',async()=>{const page=await rejectedRuntimePage();try{assert.equal(page.view.unavailable,true,'Typed native rejection must surface runtime unavailability');assert.equal(page.view.playlistRuntime,null);assert.equal(page.view.itemRuntime,null);}finally{page.dispose();}});
await check('Same-revision native busy cancellation rehydrates rejected scopes once',async()=>{const page=await rejectedRuntimePage();try{
  page.bridge.receive(event('BgmEditorInvalidated',header()));await page.flush();const read=page.bridge.sent.at(-1);if(read.type==='GetBgmEditorSnapshot'){page.bridge.receive(reply(read,snapshot()));await page.flush();}
  const reads=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState');assert.equal(reads.length,4,'Busy true→false establishes fresh native runtime bindings');
  for(const command of reads.slice(2)){const r=runtime();if(command.payload.scope==='item')Object.assign(r.state,{scope:'item',itemId});page.bridge.receive(reply(command,r));}await page.flush();assert.equal(page.view.unavailable,false);assert.equal(page.view.playlistRuntime.currentTrackId,b);assert.equal(page.view.itemRuntime.currentTrackId,b);
  const total=page.bridge.sent.length;page.bridge.receive(event('BgmEditorInvalidated',header()));await page.flush();assert.equal(page.bridge.sent.length,total,'Repeated identical native availability does not poll or replay');assert(page.bridge.sent.every(c=>['GetBgmEditorSnapshot','GetBgmRuntimeState'].includes(c.type)),'Recovery is hydration only, never authored/Use replay');
}finally{page.dispose();}});
await check('Successful Item runtime hydration cannot clear a rejected Playlist scope',async()=>{const page=await adapterPage();try{page.bridge.receive(reply(page.bridge.sent.at(-1),snapshot()));await page.flush();const reads=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState');page.bridge.receive(reply(reads.find(c=>c.payload.scope==='playlist'),{status:'rejected',reason:'unavailable',state:null}));const r=runtime();Object.assign(r.state,{scope:'item',itemId});page.bridge.receive(reply(reads.find(c=>c.payload.scope==='item'),r));await page.flush();assert.equal(page.view.unavailable,true);assert.equal(page.view.playlistRuntime,null);assert.equal(page.view.itemRuntime.currentTrackId,b);}finally{page.dispose();}});
await check('Runtime hydration success does not erase an independent authored-read error',async()=>{const page=await adapterPage();try{page.bridge.receive(reply(page.bridge.sent.at(-1),snapshot()));await page.flush();const runtimeReads=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState');page.bridge.receive(event('BgmEditorInvalidated',{...header(),revision:'11'}));await page.flush();const read=page.bridge.sent.at(-1);assert.equal(read.type,'GetBgmEditorSnapshot');page.bridge.receive({...reply(read,null),ok:false,error:'snapshot-unavailable'});await page.flush();for(const command of runtimeReads){const r=runtime();if(command.payload.scope==='item')Object.assign(r.state,{scope:'item',itemId});page.bridge.receive(reply(command,r));}await page.flush();assert.equal(page.view.unavailable,true,'Authored read failure retains its own authority despite healthy C3 facts');assert.equal(page.view.playlistRuntime.currentTrackId,b);}finally{page.dispose();}});
await check('Changing Item reads only its runtime and preserves the pending Playlist binding',async()=>{
  const page=await adapterPage();
  try{
    page.bridge.receive(reply(page.bridge.sent.at(-1),snapshot()));await page.flush();
    const original=page.bridge.sent.filter(command=>command.type==='GetBgmRuntimeState');
    page.view.onItem(otherItem);await page.flush();
    const read=page.bridge.sent.at(-1);assert.equal(read.type,'GetBgmEditorSnapshot');
    page.bridge.receive(reply(read,{...snapshot(),selectedItemId:otherItem}));await page.flush();
    const fresh=page.bridge.sent.filter(command=>command.type==='GetBgmRuntimeState').slice(original.length);
    assert.deepEqual(fresh.map(command=>[command.payload.scope,command.payload.itemId]),[['item',otherItem]]);
    page.bridge.receive(reply(fresh[0],{status:'rejected',reason:'unavailable',state:null}));
    for(const command of original){
      const result=runtime();if(command.payload.scope==='item')Object.assign(result.state,{scope:'item',itemId});
      page.bridge.receive(reply(command,result));
    }
    await page.flush();
    assert.equal(page.view.unavailable,true);assert.equal(page.view.snapshot.selectedItemId,otherItem);
    assert.equal(page.view.playlistRuntime.currentTrackId,b);assert.equal(page.view.itemRuntime,null);
  }finally{page.dispose();}
});
await check('Music reports applied and pending output mute without changing either authored queue',async()=>{
  const page=await adapterPage();
  try{
    const authored=snapshot();page.bridge.receive(reply(page.bridge.sent.at(-1),authored));await page.flush();
    assert.equal(page.view.outputMute,'applied');
    for(const [desired,applied,known,label] of [[true,false,false,'requested'],[false,true,true,'applied'],[false,false,true,null]]){
      page.bridge.receive(event('AudioEffectsChanged',{...audioState,desiredMuted:desired,appliedMuted:applied,muteKnown:known}));
      await page.flush();assert.equal(page.view.outputMute,label);
      assert.deepEqual(page.view.snapshot.playlistQueue,authored.playlistQueue);
      assert.deepEqual(page.view.snapshot.itemQueue,authored.itemQueue);
    }
  }finally{page.dispose();}
});
await check('Native availability edge rearms healthy-looking scopes whose Host binding may have retired',async()=>{const page=await adapterPage();try{page.bridge.receive(reply(page.bridge.sent.at(-1),snapshot()));await page.flush();const old=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState');for(const command of old){const r=runtime();if(command.payload.scope==='item')Object.assign(r.state,{scope:'item',itemId});page.bridge.receive(reply(command,r));}await page.flush();assert.equal(page.view.unavailable,false);page.bridge.receive(event('BgmEditorInvalidated',{...header(),busy:true}));await page.flush();page.bridge.receive(event('BgmEditorInvalidated',header()));await page.flush();const read=page.bridge.sent.at(-1);assert.equal(read.type,'GetBgmEditorSnapshot');page.bridge.receive(reply(read,snapshot()));await page.flush();const fresh=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState').slice(2);assert.equal(fresh.length,2,'Both native scope bindings rearm on availability without a synthetic runtime reset');for(const command of fresh){const r=runtime();if(command.payload.scope==='item')Object.assign(r.state,{scope:'item',itemId});page.bridge.receive(reply(command,r));}await page.flush();assert.equal(page.view.playlistRuntime.currentTrackId,b);const total=page.bridge.sent.length;page.bridge.receive(event('BgmEditorInvalidated',header()));await page.flush();assert.equal(page.bridge.sent.length,total);}finally{page.dispose();}});
await check('Late rejected hydration cannot override successful availability recovery',async()=>{const page=await adapterPage();try{const busy=snapshot();busy.busy=true;page.bridge.receive(reply(page.bridge.sent.at(-1),busy));await page.flush();const old=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState');page.bridge.receive(event('BgmEditorInvalidated',header()));await page.flush();page.bridge.receive(reply(page.bridge.sent.at(-1),snapshot()));await page.flush();const fresh=page.bridge.sent.filter(c=>c.type==='GetBgmRuntimeState').slice(2);assert.equal(fresh.length,2);for(const command of fresh){const r=runtime();if(command.payload.scope==='item')Object.assign(r.state,{scope:'item',itemId});page.bridge.receive(reply(command,r));}await page.flush();for(const command of old)page.bridge.receive(reply(command,{status:'rejected',reason:'unavailable',state:null}));await page.flush();assert.equal(page.view.unavailable,false);assert.equal(page.view.playlistRuntime.currentTrackId,b);assert.equal(page.view.itemRuntime.currentTrackId,b);}finally{page.dispose();}});
fs.mkdirSync(cache,{recursive:true});fs.writeFileSync(new URL('checks.json',cache),JSON.stringify({checks,pass:checks.every(c=>c.pass)},null,2)+'\n');for(const c of checks)console.log(`${c.pass?'PASS':'FAIL'} ${c.name}${c.error?'\n'+c.error:''}`);console.log(`${checks.filter(c=>c.pass).length}/${checks.length} C4 frontend focused checks PASS`);if(checks.some(c=>!c.pass))process.exitCode=1;
