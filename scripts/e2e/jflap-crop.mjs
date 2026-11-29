// Ticket 08: source-based crop editor gestures, saved pixels and repeat editing via CDP.
// Run from the repo root after pnpm build: node scripts/e2e/jflap-crop.mjs
// Creates a throwaway /tmp/jflap08-* profile and saves editor.png there.
// No audio device is needed: fixture albums are loaded stopped through the Rust sidecar.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import assert from 'node:assert/strict'
const repo = process.cwd()
const root = mkdtempSync('/tmp/jflap08-'), ud = root + '/profile', dirs = [root + '/Album A', root + '/Album B']
for (const dir of dirs) { mkdirSync(dir); copyFileSync(repo + '/engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', dir + '/01.wav') }
mkdirSync(ud + '-dev')
writeFileSync(ud + '-dev/rack.json', JSON.stringify({ sort: 'recent', entries: dirs.map(dir => ({ dir, text: dir, image: null, bg: '#333333', ink: '#ffffff', lastUsed: 1 })) }))
writeFileSync(ud + '-dev/settings.json', JSON.stringify({ session: { path: dirs[0]+'/01.wav', album: dirs[0], index: 0, positionMs: 0 } }))
const electron = execFileSync('node',['-e','console.log(require("electron"))'],{cwd:repo+'/app'}).toString().trim()
const child = spawn(electron,['.','--inspect=9385','--remote-debugging-port=9384','--user-data-dir='+ud,'--ozone-platform=x11'],{cwd:repo+'/app',stdio:['ignore','pipe','pipe']})
let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.on('data',b=>logs+=b)
const sleep = ms=>new Promise(r=>setTimeout(r,ms)), sockets=[]
async function wait(fn) { for(let i=0;i<120;i++){const v=await fn();if(v)return v;await sleep(100)}throw Error('timeout '+logs.slice(-1800)) }
const pages = ()=>fetch('http://localhost:9384/json/list').then(r=>r.json()).catch(()=>[])
async function connect(page){const ws=new WebSocket(page.webSocketDebuggerUrl);sockets.push(ws);await new Promise(r=>ws.addEventListener('open',r));let id=0;const pending=new Map();ws.addEventListener('message',m=>{const d=JSON.parse(m.data);pending.get(d.id)?.(d)});const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});const ev=async expression=>{const r=await call('Runtime.evaluate',{expression:'(async()=>{return ('+expression+')})()',awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r));return r.result?.result?.value};return {ev,call: async (method,params) => method === 'Browser.getWindowForTarget' ? {result:{bounds:await ev('({left:window.screenX,top:window.screenY,width:window.outerWidth,height:window.outerHeight})')}} : call(method,params)}}

try {
const al = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#album'))))
const pl = await connect(await wait(async()=> (await pages()).find(p=>p.type==='page'&&!p.url.includes('#'))))
const main = await connect(await wait(async()=>fetch('http://localhost:9385/json/list').then(r=>r.json()).then(p=>p[0]).catch(()=>null)))
// Stub only the native dialog response over main's inspector; image decoding and disk I/O are real.
const fixture = root+'/landscape.png'
execFileSync('magick',['-size','2400x1600','gradient:red-blue',fixture])
await main.ev(`(()=>{globalThis.jfElectron=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');jfElectron.dialog.showOpenDialog=async()=>({canceled:false,filePaths:[${JSON.stringify(fixture)}]});return true})()`)
await wait(()=>al.ev('window.retro?.getJFlap().then(s=>s?.eligible)'))
await sleep(800);await al.ev('window.retro.toggleJFlap()')
const jf = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#jflap'))))
const click = text => jf.ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)});if(!b)throw Error('Missing button '+${JSON.stringify(text)});b.click()})()`)
await wait(()=>jf.ev("!!document.querySelector('.jf-entry')"))
const editor = () => wait(()=>jf.ev("!!document.querySelector('.jf-preview img')?.naturalWidth"))
const state = () => jf.ev('window.retro.getJFlap()')
const saved = () => JSON.parse(readFileSync(ud+'-dev/rack.json')).entries[0].custom.pages[0]
const slider = value => jf.ev(`(()=>{const r=document.querySelector('[aria-label="Zoom"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(r,${value});r.dispatchEvent(new Event('input',{bubbles:true}))})()`)
const crop = () => jf.ev(`(()=>{const i=document.querySelector('.jf-preview img'),s=440/parseFloat(i.style.width)*i.naturalWidth;return {x:Math.round((40-parseFloat(i.style.left))*s/440),y:Math.round((40-parseFloat(i.style.top))*s/440),width:Math.round(s),height:Math.round(s)}})()`)
const zoom = () => jf.ev('Number(document.querySelector(\'[aria-label="Zoom"]\').value)')
const rect = () => jf.ev("(()=>{const r=document.querySelector('.jf-preview').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()")
const mouse = (type,x,y,extra={})=>jf.call('Input.dispatchMouseEvent',{type,x,y,...extra})
await click('Add image');await editor()
const dims=await jf.ev("(()=>{const p=document.querySelector('.jf-preview'),c=document.querySelector('.jf-crop-grid');return [p.offsetWidth,p.offsetHeight,c.offsetWidth,c.offsetHeight,c.offsetLeft,c.offsetTop]})()")
assert.deepEqual(dims,[520,520,440,440,40,40])
await slider(2);await sleep(100)
assert.equal(await zoom(),2)
let before=await crop(), r=await rect()
// Real pointer movement at a page scale much smaller than 1 must use design coordinates.
await mouse('mousePressed',r.x+r.width/2,r.y+r.height/2,{button:'left',clickCount:1})
await mouse('mouseMoved',r.x+r.width/2+r.width*44/520,r.y+r.height/2,{button:'left',buttons:1})
await mouse('mouseReleased',r.x+r.width/2+r.width*44/520,r.y+r.height/2,{button:'left',clickCount:1})
await sleep(100)
let after=await crop()
assert.ok(Math.abs(after.x-(before.x-before.width/10))<=1,JSON.stringify({before,after}))
// Pointer cancellation must end the drag; subsequent moves cannot alter the crop.
await mouse('mousePressed',r.x+r.width/2,r.y+r.height/2,{button:'left',clickCount:1})
await jf.ev("document.querySelector('.jf-preview').dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1}))")
const canceled=await crop()
await mouse('mouseMoved',r.x+r.width/2+20,r.y+r.height/2+20,{buttons:1})
await mouse('mouseReleased',r.x+r.width/2+20,r.y+r.height/2+20,{button:'left',clickCount:1})
assert.deepEqual(await crop(),canceled)
assert.equal(await jf.ev("document.querySelector('.jf-preview').classList.contains('dragging')"),false)
await click('Reset');await sleep(80)
assert.equal(await zoom(),1)
await mouse('mouseWheel',r.x+r.width/2,r.y+r.height/2,{deltaX:0,deltaY:-Math.log(2)/.0015})
await sleep(150)
const wheelCrop=await crop()
assert.ok(Math.abs(await zoom()-2)<.02)
await click('Reset');await slider(2);await sleep(100)
assert.deepEqual(await crop(),wheelCrop)
await jf.ev("document.querySelector('[aria-label=\"Zoom in\"]').click()")
await sleep(80);assert.equal(await zoom(),2.2)
await jf.ev("document.querySelector('[aria-label=\"Zoom out\"]').click()")
await sleep(80);assert.equal(await zoom(),2)
await slider(4);await sleep(80)
await mouse('mousePressed',r.x+r.width/2,r.y+r.height/2,{button:'left',clickCount:1})
await mouse('mouseMoved',r.x+2000,r.y+2000,{button:'left',buttons:1})
await mouse('mouseReleased',r.x+2000,r.y+2000,{button:'left',clickCount:1})
await sleep(80)
assert.equal((await crop()).x,0);assert.equal((await crop()).y,0)
// Choose another resets only the draft; canceling the picker retains it.
await main.ev("(()=>{jfElectron.dialog.showOpenDialog=async()=>({canceled:true,filePaths:[]});return true})()")
const draft=await crop();await click('Choose another image');await sleep(100)
assert.deepEqual(await crop(),draft)
const expected=await crop()
const shot=await jf.call('Page.captureScreenshot',{format:'png'});writeFileSync(root+'/editor.png',Buffer.from(shot.result.data,'base64'))
await click('Save');await wait(()=>jf.ev("!!document.querySelector('.jf-image')"))
let page=saved();assert.deepEqual(page.crop,expected)
const source=page.source
const disk=ud+'-dev/jflap/'
// Compare actual JPEG bytes with nativeImage rendering of the preview's source-pixel rectangle.
const expectedBytes=await main.ev(`(()=>{let i=jfElectron.nativeImage.createFromPath(${JSON.stringify(disk+source)}).crop(${JSON.stringify(expected)});if(${expected.width}>1000)i=i.resize({width:1000,height:1000,quality:'best'});return i.toJPEG(90).toString('base64')})()`)
assert.equal(readFileSync(disk+page.image).toString('base64'),expectedBytes)
console.log('PASS scaled drag, pointer cancellation, 520/440 geometry, wheel/slider/buttons, clamp, Reset, saved pixels')
await click('Edit');await editor();assert.deepEqual(await crop(),expected)
assert.equal(await jf.ev("document.querySelector('.jf-preview img').naturalWidth"),2000)
await click('Reset');await click('Cancel');await sleep(100);assert.deepEqual(saved(),page)
await click('Edit');await editor();await slider(2);await sleep(80)
await jf.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
await jf.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
await wait(()=>jf.ev("!!document.querySelector('.jf-image')"));assert.deepEqual(saved(),page);assert.equal((await state()).open,true)
const replacement=root+'/portrait.png';execFileSync('magick',['-size','600x1200','gradient:green-yellow',replacement])
await main.ev(`(()=>{jfElectron.dialog.showOpenDialog=async()=>({canceled:false,filePaths:[${JSON.stringify(replacement)}]});return true})()`)
await click('Edit');await editor();await click('Choose another image')
await wait(()=>jf.ev("document.querySelector('.jf-preview img')?.naturalWidth===600"))
assert.equal(await zoom(),1);await click('Cancel');await sleep(100);assert.deepEqual(saved(),page)
await click('Edit');await editor();await click('Reset');await click('Save')
await wait(()=>jf.ev("!!document.querySelector('.jf-image')"))
page=saved();assert.equal(page.source,source);assert.equal(page.crop.width,1333)
assert.notDeepEqual(page.crop,expected)
// Re-crop after a renderer reload, proving the editor reads saved source and metadata.
await jf.call('Page.reload');await wait(()=>jf.ev("!!document.querySelector('.jf-image')"))
await click('Edit');await editor();assert.deepEqual(await crop(),page.crop)
await click('Choose another image');await wait(()=>jf.ev("document.querySelector('.jf-preview img')?.naturalWidth===600"))
await slider(2);await sleep(100);const replacedCrop=await crop();await click('Save')
await wait(()=>jf.ev("!!document.querySelector('.jf-image')"))
assert.deepEqual(saved().crop,replacedCrop);assert.notEqual(saved().source,source)
console.log('PASS saved-source re-edit/reload, crop metadata, picker cancel, replacement Cancel/Escape preserve page, replacement Save')
console.log('PROFILE '+root)
} finally {for(const ws of sockets)ws.close();child.kill()}
