import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {connect,until} from './live.mjs';

const page=await connect('session');
const snapshot=()=>page.wire('GetMainWindowSnapshot');
const runtime=()=>page.wire('GetRuntimePlaybackSample');
const waitSnapshot=(label,condition)=>until(label,async()=>{const result=await snapshot();return condition(result)&&result;});
const waitRuntime=(label,condition)=>until(label,async()=>{const result=await runtime();return condition(result)&&result;});
const exe=path.resolve('build/live/app/DSEF.exe');
const project=path.resolve('build/live/fixtures/Color studies.json');
async function drag(selector,from,to) {
 await until('visible slider '+selector,()=>page.js(`!!document.querySelector(${JSON.stringify(selector)})`));
 const box=await page.js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=(e.querySelector('.timeline-groove')||e).getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`);
 const [x,y,w,h]=box;
 const mouse=(type,at,buttons)=>page.cdp('Input.dispatchMouseEvent',{type,x:x+w*at,y:y+h/2,button:'left',buttons,clickCount:1});
 await mouse('mouseMoved',from,0);await mouse('mousePressed',from,1);
 for(let i=1;i<=5;i++){await mouse('mouseMoved',from+(to-from)*i/5,1);await delay(24);}
 await mouse('mouseReleased',to,0);
}
async function menu(command){
 await page.click('.session-project-trigger');
 await until('file menu',()=>page.js("!!document.querySelector('[data-command]')"));
 await page.click('[data-command="'+command+'"]');
}
function observeDesktop(n) {
 const result=spawnSync('pwsh',['-NoProfile','-File','checks/observe-desktop.ps1','-SessionPid',process.argv[2],'-ExpectedExe',exe,'-ExpectedCount',String(n)],{encoding:'utf8',windowsHide:true,timeout:14000});
 if(result.status!==0)throw Error(result.stderr||result.stdout);
 return JSON.parse(result.stdout);
}
try {
 const s=await snapshot();
 assert.equal(path.resolve(s.document.path),project);
 const pl=s.project.playlists[0], [video,image]=pl.items;
 await page.click('.ed-pick-list');
 await waitSnapshot('playlist selected',s=>s.selection.playlistId===pl.id);
 await until('filmstrip visible',()=>page.js("!!document.querySelector('.ed-card-pick')"));
 const frame=id=>'.ed-cell[data-entity-id="'+id+'"]';
 await page.click(frame(video.id)+' .ed-card-pick');
 await page.click(frame(video.id)+' .ed-hover-actions button');
 let playing=await waitRuntime('decoded video',r=>r.state==='playing'&&r.active.itemId===video.id&&r.position>0);
 const advanced=await waitRuntime('progressing native clock',r=>r.active.itemId===video.id&&r.position>playing.position+.25);
 await page.click(frame(image.id)+' .ed-card-pick');
 const independent=await waitSnapshot('independent edit selection',s=>s.selection.itemId===image.id&&s.active.itemId===video.id);
 console.log('Edit/On air',independent.selection.itemId,independent.active.itemId,'native position',advanced.position);
 assert.equal(await page.js("document.querySelector('[data-native-preview-state]').dataset.nativePreviewState"),'visible');
 await page.click('.ed-play');
 const paused=await waitRuntime('paused',r=>r.state==='paused');
 await drag('.timeline-control',.18,.52);
 const sought=await waitRuntime('seek',r=>r.bindingToken===paused.bindingToken&&r.state==='paused'&&Math.abs(r.position/r.duration-.52)<.035);
 console.log('Paused seek',paused.position,'to',sought.position,'of',sought.duration);
 await page.click('[aria-label="Mute output"]');
 await waitSnapshot('applied global mute',s=>s.audioEffects.appliedMuted&&s.audioEffects.desiredMuted);
 await page.click('[aria-label="Unmute output"]');
 await waitSnapshot('applied global unmute',s=>!s.audioEffects.appliedMuted&&!s.audioEffects.desiredMuted);
 await page.click(frame(video.id)+' .ed-card-pick');
 await waitSnapshot('video selected',s=>s.selection.itemId===video.id);
 const gainTarget=video.mediaGain<.45?.62:.37;
 await drag('.ed-volume input[type=range]',.55,gainTarget);
 const edited=await waitSnapshot('authored volume',s=>s.document.dirty&&Math.abs(s.project.playlists[0].items[0].mediaGain-gainTarget)<.05);
 const volume=edited.project.playlists[0].items[0].mediaGain;
 await menu('save');
 await waitSnapshot('saved to disk',s=>!s.document.dirty);
 assert.equal(JSON.parse(fs.readFileSync(project,'utf8')).playlists[0].items[0].itemMediaVolume,volume);
 console.log('Saved item gain',volume,'and verified on disk; session output mute applied and restored');
 await page.click('[aria-label=View]');
 const opt='.ed-options input[type=checkbox]';
 const pref=(await snapshot()).preferences.highlight;
 await page.click(opt);
 await waitSnapshot('changed canvas highlight',s=>s.preferences.highlight!==pref);
 await until('checkbox shows confirmed highlight',async()=>await page.js(`document.querySelector('${opt}').checked`)!==pref);
 await page.click(opt);
 await waitSnapshot('restored canvas highlight',s=>s.preferences.highlight===pref);
 await page.click('[data-dialog-close]');
 console.log('View changed and restored native preference');
 const before=observeDesktop(0);
 await page.click('.deployment-action');
 const deployed=await waitSnapshot('desktop deployed',s=>s.desktop.hostOwned&&s.desktop.hostHealthy&&s.desktop.targetRegistered&&!s.desktop.busy);
 try {
  const desktop=observeDesktop(1);
  console.log('Real desktop target',desktop.targets[0].hwnd,desktop.targets[0].rect,'for',deployed.display.descriptor.pixelWidth,deployed.display.descriptor.pixelHeight);
  assert.equal(desktop.main.hwnd,before.main.hwnd);
  const d=deployed.display.descriptor;
  assert.deepEqual(desktop.targets[0].rect,[d.desktopX,d.desktopY,d.desktopX+d.pixelWidth,d.desktopY+d.pixelHeight]);
 } finally {
  await page.click('.deployment-action');
  await waitSnapshot('desktop removed',s=>!s.desktop.hostOwned&&!s.desktop.targetRegistered&&!s.desktop.busy);
  observeDesktop(0);
 }
 console.log('Desktop target removed; same paused playback binding', (await runtime()).bindingToken===sought.bindingToken);
} finally {page.close();}
