// Ticket 09: palette selection, dismissal and per-album accent persistence via CDP.
// Run from the repo root after pnpm build: node scripts/e2e/jflap-accent.mjs
// Creates a throwaway /tmp/jflap09-* profile and saves palette.png there.
// No audio device is needed: fixture albums are loaded stopped through the Rust sidecar.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const repo = process.cwd()
const root = mkdtempSync('/tmp/jflap09-'), ud = root + '/profile', dirs = [root + '/Album A', root + '/Album B', root + '/No cover']
for (const dir of dirs) { mkdirSync(dir); copyFileSync(repo + '/engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', dir + '/01.wav') }
for (const [i, dir] of dirs.slice(0,2).entries()) execFileSync('magick', ['-size', '96x96', i ? 'xc:blue' : 'xc:red', dir + '/cover.png'])
mkdirSync(ud + '-dev')
writeFileSync(ud + '-dev/rack.json', JSON.stringify({ sort: 'recent', entries: dirs.map(dir => ({ dir, text: dir, image: null, bg: '#333333', ink: '#ffffff', lastUsed: 1, custom: { pages: [{type:'text',title:'Album notes'}, {type:'text',description:'Second page'}], spineColor:'#112233' } })) }))
writeFileSync(ud + '-dev/settings.json', JSON.stringify({ session: { path: dirs[0]+'/01.wav', album: dirs[0], index: 0, positionMs: 0 } }))
const electron = execFileSync('node',['-e','console.log(require("electron"))'],{cwd:repo+'/app'}).toString().trim()
const child = spawn(electron,['.','--inspect=9395','--remote-debugging-port=9394','--user-data-dir='+ud,'--ozone-platform=x11'],{cwd:repo+'/app',stdio:['ignore','pipe','pipe']})
let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.on('data',b=>logs+=b)
const sleep = ms=>new Promise(r=>setTimeout(r,ms)), sockets=[]
async function wait(fn) { for(let i=0;i<120;i++){const v=await fn();if(v)return v;await sleep(100)}throw Error('timeout '+logs.slice(-1800)) }
const pages = ()=>fetch('http://localhost:9394/json/list').then(r=>r.json()).catch(()=>[])
async function connect(page){const ws=new WebSocket(page.webSocketDebuggerUrl);sockets.push(ws);await new Promise(r=>ws.addEventListener('open',r));let id=0;const pending=new Map();ws.addEventListener('message',m=>{const d=JSON.parse(m.data);pending.get(d.id)?.(d)});const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});const ev=async expression=>{const r=await call('Runtime.evaluate',{expression:'(async()=>{return ('+expression+')})()',awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r));return r.result?.result?.value};return {ev,call: async (method,params) => method === 'Browser.getWindowForTarget' ? {result:{bounds:await ev('({left:window.screenX,top:window.screenY,width:window.outerWidth,height:window.outerHeight})')}} : call(method,params)}}

try {
const al = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#album'))))
const pl = await connect(await wait(async()=> (await pages()).find(p=>p.type==='page'&&!p.url.includes('#'))))
const main = await connect(await wait(async()=>fetch('http://localhost:9395/json/list').then(r=>r.json()).then(p=>p[0]).catch(()=>null)))
await main.ev(`(()=>{globalThis.jfElectron=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return true})()`)
await wait(()=>al.ev('window.retro?.getJFlap().then(s=>s?.eligible)'))
await sleep(700);await al.ev('window.retro.toggleJFlap()')
const jf = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#jflap'))))
const ev = expression => jf.ev(expression)
const state = () => ev('window.retro.getJFlap()')
const palette = () => ev(`document.querySelector('[aria-label="Accent colour"]').click()`)
const popup = () => ev(`!!document.querySelector('.jf-palette')`)
const escape = async () => {await jf.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await jf.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})}
const synchronized = async colour => {
  await wait(async()=> (await state()).accent === colour)
  const border='rgb('+[1,3,5].map(i=>parseInt(colour.slice(i,i+2),16)).join(', ')+')'
  await wait(async()=>await ev(`getComputedStyle(document.querySelector('.jf-face')).borderTopColor`)===border)
  await wait(async()=>await al.ev(`getComputedStyle(document.querySelector('.al-tab[aria-pressed=true]'),'::after').backgroundColor`)===border)
  return border
}
await wait(()=>ev(`!!document.querySelector('[aria-label="Accent colour"]')`))
assert.equal((await state()).accentAutomatic,true)
assert.equal((await state()).accent,'#ea3e3e')
await synchronized('#ea3e3e')
// Exercise Album Edit's effective cover, rather than a renderer-provided palette.
const replaceCover = async colour => {
  const file=root+'/replacement.png';execFileSync('magick',['-size','96x96','xc:'+colour,file])
  await main.ev(`(()=>{jfElectron.dialog.showOpenDialog=async()=>({canceled:false,filePaths:[${JSON.stringify(file)}]});return true})()`)
  await pl.ev(`window.retro.openAlbumEdit(${JSON.stringify(dirs[0])})`)
  const edit=await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#edit'))))
  await wait(()=>edit.ev('window.retro?.getAlbumEdit().then(s=>!!s)'))
  await edit.ev(`(async()=>{const s=await window.retro.getAlbumEdit(),p=await window.retro.pickAlbumCover();await window.retro.saveAlbumEdit({dir:s.dir,design:s.design??'blue',custom:{},coverToken:p.token})})()`)
}
await replaceCover('green');await synchronized('#3eea40')
await palette();await wait(popup)
assert.equal(await ev(`document.querySelectorAll('[aria-label="Presets"] button').length`),8)
assert.equal(await ev(`new Set([...document.querySelectorAll('[aria-label="Presets"] button')].map(b=>b.offsetTop)).size`),1)
assert.ok(await ev(`document.querySelectorAll('[aria-label="From cover"] button').length>0`))
await ev(`document.querySelector('[aria-label="Accent #8f9cf0"]').click()`)
await synchronized('#8f9cf0')
await replaceCover('red');await synchronized('#8f9cf0')
await wait(async()=> (await state()).coverSwatches[0]==='#ea3e3e')
assert.equal((await state()).accentAutomatic,false)
if (!await popup()) await palette()
await escape();await wait(async()=>!await popup());assert.equal((await state()).open,true)
assert.equal(await ev(`document.activeElement.getAttribute('aria-label')`),'Accent colour')
await palette();await wait(popup)
await ev(`document.querySelector('.jf-face').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`)
await wait(async()=>!await popup());assert.equal((await state()).open,true)
await palette();await wait(popup)
await ev(`window.dispatchEvent(new Event('blur'))`)
await wait(async()=>!await popup());assert.equal((await state()).open,true)
await palette();await wait(popup)
await ev(`(()=>{const c=document.querySelector('[aria-label="Custom accent colour"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(c,'#123456');c.dispatchEvent(new Event('input',{bubbles:true}))})()`)
await synchronized('#123456')
const shot=await jf.call('Page.captureScreenshot',{format:'png'});writeFileSync(root+'/palette.png',Buffer.from(shot.result.data,'base64'))
const load = async index => {await pl.ev(`window.retro.send({v:1,type:'loadAlbum',path:${JSON.stringify(dirs[index])},play:false})`);await wait(async()=> (await state()).dir===dirs[index]);await sleep(500)}
await load(1);await synchronized('#3e3eea');assert.equal((await state()).accentAutomatic,true);assert.equal(await popup(),false)
await palette();await wait(popup);await ev(`document.querySelector('[aria-label="Accent #e0709a"]').click()`);await synchronized('#e0709a')
await load(0);await synchronized('#123456')
await jf.call('Page.reload');await wait(()=>ev(`!!document.querySelector('.jf-face')`));await synchronized('#123456')
const disk=JSON.parse(readFileSync(ud+'-dev/rack.json'))
assert.equal(disk.entries.find(e=>e.dir===dirs[0]).custom.accent,'#123456')
assert.equal(disk.entries.find(e=>e.dir===dirs[1]).custom.accent,'#e0709a')
assert.equal(await pl.ev(`window.retro.saveJFlapAccent({dir:${JSON.stringify(dirs[0])},revision:0,colour:'#ffffff'}).then(()=>false,()=>true)`),true)
await palette();await wait(popup);await ev(`document.querySelector('[aria-label="Use automatic cover accent"]').click()`);await synchronized('#ea3e3e')
assert.equal((await state()).accentAutomatic,true)
await load(2);await synchronized('#42c3e6')
assert.deepEqual((await state()).coverSwatches,[])
console.log('PASS effective-cover edits/automatic refresh/explicit retention/fallback, 8 presets, custom, synchronized borders/tabs, outside/Escape dismissal, album isolation, reload, automatic reset, sender rejection')
console.log('PROFILE '+root)
} finally {for(const ws of sockets)ws.close();child.kill()}
