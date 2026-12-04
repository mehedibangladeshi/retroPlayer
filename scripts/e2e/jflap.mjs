// Ticket 04: built-app tabs and one empty dependent J-Flap, driven over CDP + the main inspector.
// Run from the repo root after pnpm build: node scripts/e2e/jflap.mjs
// Creates a throwaway /tmp/jflap04-* profile and saves album.png / empty.png there.
// No audio device is needed: fixture albums are loaded stopped through the Rust sidecar.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { waitStable } from './settle.mjs'
const repo = process.cwd()
const root = mkdtempSync('/tmp/jflap04-'), ud = root + '/profile', dirs = [root + '/Album A', root + '/Album B']
for (const dir of dirs) { mkdirSync(dir); copyFileSync(repo + '/engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', dir + '/01.wav') }
mkdirSync(ud + '-dev')
writeFileSync(ud + '-dev/rack.json', JSON.stringify({ sort: 'recent', entries: dirs.map(dir => ({ dir, text: dir, image: null, bg: '#333333', ink: '#ffffff', lastUsed: 1 })) }))
writeFileSync(ud + '-dev/settings.json', JSON.stringify({ session: { path: dirs[0]+'/01.wav', album: dirs[0], index: 0, positionMs: 0 } }))
const electron = execFileSync('node',['-e','console.log(require("electron"))'],{cwd:repo+'/app'}).toString().trim()
const child = spawn(electron,['.','--inspect=9355','--remote-debugging-port=9354','--user-data-dir='+ud,'--ozone-platform=x11'],{cwd:repo+'/app',stdio:['ignore','pipe','pipe']})
let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.on('data',b=>logs+=b)
const sleep = ms=>new Promise(r=>setTimeout(r,ms)), sockets=[]
async function wait(fn) { for(let i=0;i<120;i++){const v=await fn();if(v)return v;await sleep(100)}throw Error('timeout '+logs.slice(-1800)) }
const pages = ()=>fetch('http://localhost:9354/json/list').then(r=>r.json()).catch(()=>[])
async function connect(page){const ws=new WebSocket(page.webSocketDebuggerUrl);sockets.push(ws);await new Promise(r=>ws.addEventListener('open',r));let id=0;const pending=new Map();ws.addEventListener('message',m=>{const d=JSON.parse(m.data);pending.get(d.id)?.(d)});const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});const ev=async expression=>{const r=await call('Runtime.evaluate',{expression:'(async()=>{return ('+expression+')})()',awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r));return r.result?.result?.value};return {ev,call: async (method,params) => method === 'Browser.getWindowForTarget' ? {result:{bounds:await ev('({left:window.screenX,top:window.screenY,width:window.outerWidth,height:window.outerHeight})')}} : call(method,params)}}
try {
const al = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#album'))))
const main = await connect(await wait(async()=>fetch('http://localhost:9355/json/list').then(r=>r.json()).then(p=>p[0]).catch(()=>null)))
const pl = await connect(await wait(async()=> (await pages()).find(p=>p.type==='page'&&!p.url.includes('#'))))
await wait(()=>al.ev('window.retro?.getJFlap().then(s=>s?.eligible)'))
assert.equal(await al.ev('(await window.retro.getJFlap()).open'),false)
assert.equal((await pages()).filter(p=>p.url.endsWith('#jflap')).length,0)
await wait(()=>al.ev("document.querySelectorAll('.al-tab').length===3"))
const style=await al.ev(`(()=>{const b=document.querySelectorAll('.al-tab')[1],s=getComputedStyle(b);return {font:s.fontFamily,color:s.color,bg:s.backgroundColor,old:[...document.images].some(i=>i.src.includes('album-buttons'))}})()`)
assert.match(style.font,/Montserrat/); assert.equal(style.color,'rgb(232, 232, 236)');assert.equal(style.bg,'rgb(55, 58, 65)');assert.equal(style.old,false)
console.log('PASS startup folded; baked labels removed; Montserrat and exact resting colors')
await pl.ev('window.retro.toggleJFlap()');await sleep(150);assert.equal(await al.ev('(await window.retro.getJFlap()).open'),false)
await al.ev("document.querySelectorAll('.al-tab')[1].click()")
const jf=await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#jflap'))))
await wait(()=>jf.ev("document.querySelectorAll('.jf-entry').length===2"))
await al.ev("document.querySelectorAll('.al-tab')[2].click()")
assert.deepEqual(await al.ev("[...document.querySelectorAll('.al-tab')].map(b=>b.getAttribute('aria-pressed'))"),['false','true','true'])
assert.equal(await al.ev("getComputedStyle(document.querySelectorAll('.al-tab')[1]).color"),'rgb(232, 232, 236)')
assert.equal(await al.ev("getComputedStyle(document.querySelectorAll('.al-tab')[1],'::after').backgroundColor"),'rgb(66, 195, 230)')
for (const [name, c] of [['album',al],['empty',jf]]) {
 const shot = await c.call('Page.captureScreenshot',{format:'png'})
 writeFileSync(root+'/'+name+'.png',Buffer.from(shot.result.data,'base64'))
}
console.log('PASS authorized album toggle; independent lyric mode; active colors/underline; two add entry points')
await jf.ev("document.querySelectorAll('.jf-entry')[1].click()")
await wait(()=>al.ev("window.retro.getJFlap().then(s=>s.draft==='text')"))
const old=await al.ev('window.retro.getJFlap()')
await pl.ev(`window.retro.send({v:1,type:'loadAlbum',path:${JSON.stringify(dirs[1])},play:false})`)
await wait(()=>al.ev(`window.retro.getJFlap().then(s=>s.dir===${JSON.stringify(dirs[1])})`))
assert.equal(await jf.ev('(await window.retro.getJFlap()).draft'),null)
await jf.ev(`window.retro.jFlapEntry('image',${old.revision})`);await sleep(150);assert.equal(await jf.ev('(await window.retro.getJFlap()).draft'),null)
console.log('PASS retarget clears draft and rejects stale entry reply')
// Retargeting starts a 600ms native width animation; renderer state arrives before it ends.
const settled = await waitStable(async () => ({
 flap: (await jf.call('Browser.getWindowForTarget')).result.bounds,
 album: (await al.call('Browser.getWindowForTarget')).result.bounds
}), {ready: ({flap,album}) => flap.left === album.left + album.width && flap.height === flap.width + 26})
const geom={result:{bounds:settled.flap}}, ag={result:{bounds:settled.album}}
assert.equal(geom.result.bounds.left,ag.result.bounds.left+ag.result.bounds.width)
assert.equal(geom.result.bounds.height,geom.result.bounds.width+26)
console.log('PASS one square native page with fixed chrome and flush album-right hinge',geom.result.bounds)
await jf.ev('window.retro.toggleShade()'); await sleep(300)
assert.equal((await jf.call('Browser.getWindowForTarget')).result.bounds.height,geom.result.bounds.height) // the J-Flap never shades
await jf.ev('window.retro.toggleShade()')
const unshaded=await waitStable(async () => (await jf.call('Browser.getWindowForTarget')).result.bounds, {ready:b=>b.height===b.width+26})
assert.equal(unshaded.height,unshaded.width+26)
console.log('PASS shade request leaves the J-Flap bounds unchanged')
await jf.ev('window.retro.closeWindow()');await wait(()=>al.ev('window.retro.getJFlap().then(s=>!s.open)'));await sleep(100)
assert.equal(await al.ev("document.activeElement.textContent"),'J-Flap')
await al.ev('window.retro.toggleJFlap()');await wait(()=>al.ev('window.retro.getJFlap().then(s=>s.open)'))
await jf.ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");await wait(()=>al.ev('window.retro.getJFlap().then(s=>!s.open)'));assert.equal(await al.ev('document.activeElement.textContent'),'J-Flap')
await al.ev('window.retro.toggleJFlap()');await wait(()=>al.ev('window.retro.getJFlap().then(s=>s.open)'))
await al.ev('window.retro.toggleShade()');await wait(()=>al.ev('window.retro.getJFlap().then(s=>!s.open)'))
await al.ev('window.retro.toggleShade()');await sleep(300);assert.equal(await al.ev('(await window.retro.getJFlap()).open'),false)
console.log('PASS close/Escape restore tab focus; album shade folds without auto reopening')
await al.ev('window.retro.toggleJFlap()');await wait(()=>al.ev('window.retro.getJFlap().then(s=>s.open)'))
await pl.ev('window.retro.minimizeWindow()');await sleep(500)
assert.equal(await al.ev('(await window.retro.getJFlap()).open'),true,'app minimization preserves open flap session')
await main.ev(`process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>!w.webContents.getURL().includes('#')).restore()`)
await sleep(600)
assert.equal(await al.ev('(await window.retro.getJFlap()).open'),true)
console.log('PASS app minimization and restore preserve flap session')
const menu = async (label) => main.ev(`(()=>{const {Menu,BrowserWindow}=process.mainModule.require('electron');const old=Menu.prototype.popup;let menu;Menu.prototype.popup=function(){menu=this};try{BrowserWindow.getAllWindows().find(w=>!w.webContents.getURL().includes('#')).webContents.emit('context-menu',{})}finally{Menu.prototype.popup=old}const items=menu.items.find(i=>i.label==='Windows').submenu.items;if(${JSON.stringify(label)})items.find(i=>i.label===${JSON.stringify(label)})?.click();return items.map(i=>({label:i.label,checked:i.checked,enabled:i.enabled}))})()`)
const items=await menu(null)
assert.ok(!items.some(i=>i.label==='J-Flap'))
await menu('Reset Windows');await sleep(900)
assert.equal(await al.ev('(await window.retro.getJFlap()).open'),false)
await menu('Lock Windows');await wait(()=>al.ev('window.retro.getLocked()'))
await al.ev('window.retro.toggleJFlap()');await wait(()=>al.ev('(await window.retro.getJFlap()).open'))
assert.equal(await al.ev('window.retro.getLocked()'),true)
await main.ev(`(()=>{const {BrowserWindow}=process.mainModule.require('electron');const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('#album'));const b=w.getBounds();w.setPosition(b.x+20,b.y+10)})()`)
await sleep(900)
const {a,f}=await waitStable(async()=>({a:await al.ev('({x:screenX,w:outerWidth})'),f:await jf.ev('({x:screenX,w:outerWidth})')}), {ready:({a,f})=>f.x===a.x+a.w})
assert.equal(f.x,a.x+a.w)
console.log('PASS Windows menu excludes flap; Reset folds; lock stays valid; hinge follows locked album movement')
await menu('Album');await wait(()=>al.ev('!(await window.retro.getJFlap()).open'))
await menu('Album');await sleep(300);assert.equal(await al.ev('(await window.retro.getJFlap()).open'),false)
const saved=JSON.parse(readFileSync(ud+'-dev/settings.json'))
assert.ok(!('jflapWindow' in saved));assert.ok(!saved.hiddenWindows?.includes('jflap'))
console.log('PASS album hide/show folds without reopening; settings have no flap bounds or visibility')
console.log('PROFILE '+root)
} finally {for(const ws of sockets)ws.close();child.kill()}
