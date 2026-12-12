import assert from 'node:assert/strict';
import path from 'node:path';
import {connect,until} from './live.mjs';

// Run against a disposable two-playlist project in the native test Session.
const project=path.resolve(process.argv[2]);
const main=await connect('session'), launcher=await connect('launcher');
const state=()=>main.wire('GetMainWindowSnapshot');
const sample=()=>main.wire('GetRuntimePlaybackSample');
const panel='.ed-property-panel', grip='.ed-property-grip', rate=panel+' .inspector-rate-entry input';
const name=panel+' .inspector-name', policy=panel+' .session-choice';
const value=selector=>main.js('document.querySelector('+JSON.stringify(selector)+').value');
function rectangle(selector) {
  return main.js('document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect().toJSON()');
}
function mouse(type,x,y,buttons=0) {
  return main.cdp('Input.dispatchMouseEvent',{type,x,y,buttons,button:type==='mouseMoved'&&!buttons?'none':'left',clickCount:1});
}
async function resizePanel(dx,dy) {
  const box=await rectangle(panel), x=box.right-4, y=box.bottom-4;
  await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y,1);
  await mouse('mouseMoved',x+dx,y+dy,1);await mouse('mouseReleased',x+dx,y+dy);
  return rectangle(panel);
}
async function checkFieldsFit() {
  const facts=await main.js(`(()=>{
    const p=document.querySelector('.ed-property-panel'), bounds=p.getBoundingClientRect();
    const visible=[...p.querySelectorAll('input,button,output,.inspector-property-label')].map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
    return {outside:visible.filter(r=>r.top<bounds.top||r.left<bounds.left||r.right>bounds.right||r.bottom>bounds.bottom).length,
      height:p.clientHeight,scrollHeight:p.scrollHeight,bodyOverflow:getComputedStyle(p.querySelector('.ed-property-body')).overflowY};
  })()`);
  assert.equal(facts.outside,0,'every visible control fits inside the panel');
  assert.ok(facts.scrollHeight<=facts.height+1,'panel contents fit without scrolling');
  assert.ok(!['auto','scroll'].includes(facts.bodyOverflow),'no scrollable body');
}
async function click(selector) {
  const point=await until('accessible '+selector,()=>main.js(`(()=>{
    const el=document.querySelector(${JSON.stringify(selector)});if(!el||el.matches(':disabled'))return false;
    el.scrollIntoView({block:'nearest',inline:'nearest'});const r=el.getBoundingClientRect();
    const x=r.x+r.width/2,y=r.y+r.height/2;return el.contains(document.elementFromPoint(x,y))&&{x,y};
  })()`));
  await mouse('mouseMoved',point.x,point.y);await mouse('mousePressed',point.x,point.y,1);await mouse('mouseReleased',point.x,point.y);
}
async function key(key,code) {
  for(const type of ['keyDown','keyUp'])await main.cdp('Input.dispatchKeyEvent',{type,key,windowsVirtualKeyCode:code,
    ...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
}
async function fill(selector,text) {
  await click(selector);
  await main.js('document.activeElement.select()');await main.cdp('Input.insertText',{text});
}
async function language(next) {
  await launcher.click('[data-settings-open]');
  await launcher.js(`(()=>{const picker=document.querySelector('[data-settings-language]');picker.value=${JSON.stringify(next)};picker.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await launcher.click('[data-settings-ok]');
  await until('language propagated to the native Session',()=>main.js('document.querySelector(".field-main").dataset.language==='+JSON.stringify(next)));
}
let restoreLanguage;
try {
  const initial=await state();assert.equal(path.resolve(initial.document.path),project);
  const [first,second]=initial.project.playlists;
  const video=first.items.find(item=>item.enabled&&item.kind==='video');
  assert.ok(second&&video);
  const playlistPick=id=>'.ed-list-row[data-entity-id="'+id+'"] .ed-pick-list';
  const videoFrame='.ed-cell[data-entity-id="'+video.id+'"]';
  await click(playlistPick(first.id));
  if(!(await sample()).hasMedia){
    const disabledVideo=first.items.find(item=>!item.enabled&&item.kind==='video');
    await click('.ed-cell[data-entity-id="'+disabledVideo.id+'"] .ed-card-pick');
    await until('selected disabled video',async()=>(await state()).selection.itemId===disabledVideo.id);
    assert.equal((await sample()).canPlayPause,false);
    assert.equal(await main.js('document.querySelector(".ed-play").disabled'),true);
    const play=await rectangle('.ed-play'),px=play.left+play.width/2,py=play.top+play.height/2;
    await mouse('mousePressed',px,py,1);await mouse('mouseReleased',px,py);
    assert.equal((await sample()).hasMedia,false);
  }
  await click(videoFrame+' .ed-card-pick');
  await until('selected video',async()=>(await state()).selection.itemId===video.id);
  await click(videoFrame+' .ed-hover-actions button');
  await until('native video playing',async()=>{const r=await sample();return r.state==='playing'&&r.active.itemId===video.id;});
  await click('.ed-play');await until('paused at the chosen item',async()=>(await sample()).state==='paused');
  await click('.ed-properties');
  await until('modeless media panel',()=>main.js('!!document.querySelector(".ed-property-panel[aria-modal=false]") && !document.querySelector(":modal")'));
  const opened=await rectangle(panel), preview=await rectangle('.preview-native-surface'), workspace=await rectangle('.ed-property-layer');
  const within=(origin,size,max)=>Math.max(0,Math.min(origin,max-size));
  const expectedLeft=workspace.left+within(preview.left-workspace.left+(preview.width-opened.width)/2,opened.width,workspace.width);
  const expectedTop=workspace.top+within(preview.top-workspace.top+(preview.height-opened.height)/2,opened.height,workspace.height);
  assert.ok(Math.abs(opened.left-expectedLeft)<2&&Math.abs(opened.top-expectedTop)<2,'centered over Preview');
  assert.equal(await main.js("getComputedStyle(document.querySelector('.ed-property-grip')).cursor"),'default');
  await checkFieldsFit();
  const before=await rectangle(grip);
  const x=before.left+30,y=before.top+16;
  await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y,1);await mouse('mouseMoved',x-72,y+32,1);await mouse('mouseReleased',x-72,y+32);
  const after=await rectangle(grip);
  assert.ok(before.left-after.left>=69&&after.top-before.top>=29,'two-axis drag');
  const draft=video.rate===1.6?'1.7':'1.6', alias=video.alias+' draft';
  await fill(rate,draft);await fill(name,alias);
  // Moving the tool is not editing-finished for the focused name field.
  const handle=await rectangle(grip), hx=handle.left+24, hy=handle.top+15;
  await mouse('mousePressed',hx,hy,1);await mouse('mouseMoved',hx+10,hy-8,1);await mouse('mouseReleased',hx+10,hy-8);
  assert.equal(await main.js('document.activeElement===document.querySelector('+JSON.stringify(name)+')'),true);
  const priorSize=await rectangle(panel), resized=await resizePanel(50,38);
  assert.ok(resized.width-priorSize.width>45&&resized.height-priorSize.height>33,'two-axis resize');
  assert.ok(Math.abs(resized.left-priorSize.left)<2&&Math.abs(resized.top-priorSize.top)<2,'sizing anchors the opposite corner');
  assert.equal(await value(rate),draft);assert.equal(await value(name),alias);await checkFieldsFit();
  const originalLanguage=initial.language.effective;
  restoreLanguage=originalLanguage;
  await language(originalLanguage==='en'?'zh_CN':'en');
  assert.equal(await value(rate),draft);assert.equal(await value(name),alias);
  const afterSwitch=(await state()).project.playlists[0].items.find(item=>item.id===video.id);
  assert.equal(afterSwitch.rate,video.rate);assert.equal(afterSwitch.alias,video.alias);
  await language(originalLanguage);restoreLanguage=undefined;
  assert.equal(await value(name),alias);assert.equal(await value(rate),draft);
  await fill(name,video.alias);

  await click(playlistPick(second.id));await until('browsed second playlist',async()=>(await state()).selection.playlistId===second.id);
  assert.equal(await main.js('document.querySelector(".ed-property-grip h2").textContent'),video.alias);
  assert.equal(await main.js('document.querySelector(".ed-active-playlist").textContent'),first.alias);
  assert.equal(await main.js('document.querySelector(".ed-slate strong").textContent'),video.alias);
  await click('.ed-play');await until('resumed while editing',async()=>{const r=await sample();return r.state==='playing'&&r.active.itemId===video.id;});
  await click('.ed-play');await until('paused while editing',async()=>(await sample()).state==='paused');
  await until('native preview visible beneath panel',()=>main.js("document.querySelector('.preview-native-surface').dataset.nativePreviewState==='visible'"));
  await click(panel+' .inspector-apply');
  await until('rate applied to original target',async()=>{
    const latest=await state();
    return latest.project.playlists[0].items.find(i=>i.id===video.id).rate===Number(draft)
      && !latest.audioEffects.effects.some(e=>e.scope==='structural'&&['preparing','pending'].includes(e.phase))
      && await main.js(`document.querySelector('.field-main').dataset.authoredRevision===${JSON.stringify(latest.document.authoredRevision)} && document.querySelector('.field-main').dataset.authoredBusy==='false'`);
  });

  const originalMode=await value(policy);
  await click(policy);
  await until('expanded warm strategy menu',()=>main.js("!!document.querySelector('.inspector-choice-menu[open]')"));
  const palette=await main.js(`(()=>{
    const trigger=document.querySelector(${JSON.stringify(policy)}),menu=document.querySelector('.inspector-choice-menu');
    return [trigger,menu,menu.querySelector('[aria-selected=true]')].map(el=>getComputedStyle(el).backgroundColor);
  })()`);
  for(const color of palette)assert.ok(Number(color.match(/\d+/)[0])>200,color);
  assert.equal(await main.js("document.activeElement.getAttribute('aria-selected')"),'true');
  await key(originalMode==='custom'?'Home':'End',originalMode==='custom'?36:35);
  const nextMode=await main.js('document.activeElement.dataset.choiceValue');assert.notEqual(nextMode,originalMode);
  await key('Enter',13);
  await until('applied strategy after keyboard selection',()=>main.js('document.querySelector('+JSON.stringify(policy)+').value==='+JSON.stringify(nextMode)));
  const edited=(await state()).project.playlists[0].items.find(i=>i.id===video.id);assert.equal(edited.presentation.mediaPresentation.mode,nextMode);
  await resizePanel(-320,-380);await checkFieldsFit();
  await click(panel+' [data-dialog-close]');
  assert.equal(await main.js('!!document.querySelector(".ed-property-panel")'),false);
  console.log({drag:{x:after.left-before.left,y:after.top-before.top},preservedDrafts:[draft,alias],playbackPlaylist:first.alias,
    editingSelection:second.alias,editedVideo:video.alias,strategy:nextMode,palette});
} finally {
  try {if(restoreLanguage)await language(restoreLanguage);} finally {main.close();launcher.close();}
}
