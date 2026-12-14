// Ticket 05: text editor, validation, clear, and restart persistence via built-app CDP.
// Run from the repo root after pnpm build: node scripts/e2e/jflap-text.mjs
// Creates a throwaway /tmp/jflap05-* profile and saves text.png there.
// No audio device is needed: fixture albums are loaded stopped through the Rust sidecar.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const repo = process.cwd()
const root = mkdtempSync('/tmp/jflap05-'), ud = root + '/profile', dirs = [root + '/Album A', root + '/Album B']
for (const dir of dirs) { mkdirSync(dir); copyFileSync(repo + '/engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', dir + '/01.wav') }
mkdirSync(ud + '-dev')
writeFileSync(ud + '-dev/rack.json', JSON.stringify({ sort: 'recent', entries: dirs.map(dir => ({ dir, text: dir, image: null, bg: '#333333', ink: '#ffffff', lastUsed: 1 })) }))
writeFileSync(ud + '-dev/settings.json', JSON.stringify({ session: { path: dirs[0]+'/01.wav', album: dirs[0], index: 0, positionMs: 0 } }))
const electron = execFileSync('node',['-e','console.log(require("electron"))'],{cwd:repo+'/app'}).toString().trim()
const child = spawn(electron,['.','--inspect=9365','--remote-debugging-port=9364','--user-data-dir='+ud,'--ozone-platform=x11'],{cwd:repo+'/app',stdio:['ignore','pipe','pipe']})
let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.on('data',b=>logs+=b)
const sleep = ms=>new Promise(r=>setTimeout(r,ms)), sockets=[]
async function wait(fn) { for(let i=0;i<120;i++){const v=await fn();if(v)return v;await sleep(100)}throw Error('timeout '+logs.slice(-1800)) }
const pages = ()=>fetch('http://localhost:9364/json/list').then(r=>r.json()).catch(()=>[])
async function connect(page){const ws=new WebSocket(page.webSocketDebuggerUrl);sockets.push(ws);await new Promise(r=>ws.addEventListener('open',r));let id=0;const pending=new Map();ws.addEventListener('message',m=>{const d=JSON.parse(m.data);pending.get(d.id)?.(d)});const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});const ev=async expression=>{const r=await call('Runtime.evaluate',{expression:'(async()=>{return ('+expression+')})()',awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r));return r.result?.result?.value};return {ev,call: async (method,params) => method === 'Browser.getWindowForTarget' ? {result:{bounds:await ev('({left:window.screenX,top:window.screenY,width:window.outerWidth,height:window.outerHeight})')}} : call(method,params)}}

try {
const al = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#album'))))
const pl = await connect(await wait(async()=> (await pages()).find(p=>p.type==='page'&&!p.url.includes('#'))))
await wait(()=>al.ev('window.retro?.getJFlap().then(s=>s?.eligible)'))
await sleep(800)
await al.ev('window.retro.toggleJFlap()')
const jf = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#jflap'))))
const click = text => jf.ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)});if(!b)throw Error('Missing button '+${JSON.stringify(text)});b.click()})()`)
const input = async (selector,value) => {
 // Input events need the native window focused, not merely a DOM activeElement.
 await jf.call('Page.bringToFront')
 await wait(()=>jf.ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e || getComputedStyle(e).visibility!=='visible' || e.closest('[inert]'))return false;e.focus();return document.activeElement===e})()`))
 const expected=await jf.ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.setSelectionRange(e.value.length,e.value.length);return (e.value+${JSON.stringify(value)}).slice(0,e.maxLength)})()`)
 await jf.call('Input.insertText',{text:value})
 await wait(()=>jf.ev(`document.querySelector(${JSON.stringify(selector)})?.value===${JSON.stringify(expected)}`))
}
await wait(()=>jf.ev("!!document.querySelector('.jf-entry')"))
await click('Add text')
await wait(()=>jf.ev("!!document.querySelector('#jf-title')"))
assert.equal(await jf.ev("document.querySelector('.jf-actions span').textContent"),'Both empty removes this page')
await input('#jf-title','T'.repeat(54)); await input('#jf-description','D'.repeat(1080))
await wait(()=>jf.ev("document.querySelectorAll('.jf-field .warn').length===2"))
assert.deepEqual(await jf.ev("[...document.querySelectorAll('.jf-field .warn')].map(e=>e.textContent)"),['54 / 60','1080 / 1200'])
await click('Save');await wait(()=>jf.ev("!!document.querySelector('.jf-text.both')"))
console.log('PASS editor counters at 54/1080, exact empty-removal hint, combined layout')
const original = await jf.ev('(await window.retro.getJFlap()).pages')
await jf.ev("document.querySelector('[aria-label=\"Edit page 1\"]').click()")
await wait(()=>jf.ev("!!document.querySelector('#jf-title')"))
await input('#jf-title','unsaved');await click('Cancel')
assert.deepEqual(await jf.ev('(await window.retro.getJFlap()).pages'),original)
await jf.ev("document.querySelector('[aria-label=\"Edit page 1\"]').click()")
await wait(()=>jf.ev("!!document.querySelector('#jf-title')"))
await jf.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
await wait(()=>jf.ev("!document.querySelector('#jf-title')"))
assert.equal(await jf.ev('(await window.retro.getJFlap()).open'),true)
assert.deepEqual(await jf.ev('(await window.retro.getJFlap()).pages'),original)
await jf.ev("document.querySelector('[aria-label=\"Clear page 1\"]').click()")
await wait(()=>jf.ev("!!document.querySelector('[role=alertdialog]')"));await click('Keep')
assert.deepEqual(await jf.ev('(await window.retro.getJFlap()).pages'),original)
console.log('PASS Cancel/Escape/Keep preserve saved data')
// Clear the selected text through genuine keyboard input, retaining the title.
await jf.ev("document.querySelector('[aria-label=\"Edit page 1\"]').click()")
await wait(()=>jf.ev("!!document.querySelector('#jf-description')"))
const erase = async selector => {
 await jf.ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.select()})()`)
 await jf.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8})
 await jf.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8})
}
await erase('#jf-description');await click('Save');await wait(()=>jf.ev("!!document.querySelector('.title-only')"))
await jf.ev("document.querySelector('[aria-label=\"Edit page 1\"]').click()")
await wait(()=>jf.ev("!!document.querySelector('#jf-title')"))
await erase('#jf-title');await input('#jf-description','Description only');await click('Save')
await wait(()=>jf.ev("!!document.querySelector('.desc-only')"))
console.log('PASS title-only and description-only approved layouts')
for (const title of ['Second','Third']) {
 await jf.ev(`document.querySelector('[aria-label="Unfold another page"]').click()`)
 await wait(()=>jf.ev("[...document.querySelectorAll('.jf-entry')].some(e=>!e.closest('[inert]')&&getComputedStyle(e).visibility==='visible')"))
 await click('Add text');await wait(()=>jf.ev("!!document.querySelector('#jf-title')"))
 await input('#jf-title',title);await click('Save')
 await wait(()=>jf.ev("!document.querySelector('#jf-title')"))
}
assert.deepEqual(await jf.ev('(await window.retro.getJFlap()).pages.map(p=>p.title??p.description)'),['Description only','Second','Third'])
assert.equal(await jf.ev("!!document.querySelector('[aria-label=\"Unfold another page\"]')"),true) // up to 5 pages: a third page still has room for more
await jf.ev("document.querySelector('[aria-label=\"Clear page 2\"]').click()")
await wait(()=>jf.ev("!!document.querySelector('[role=alertdialog]')"))
await jf.ev("document.querySelector('[role=alertdialog] button').click()")
await wait(()=>jf.ev('(await window.retro.getJFlap()).pages.length===2'))
assert.deepEqual(await jf.ev('(await window.retro.getJFlap()).pages.map(p=>p.title??p.description)'),['Description only','Third'])
await jf.ev("document.querySelector('[aria-label=\"Clear page 2\"]').click()")
await wait(()=>jf.ev("!!document.querySelector('[role=alertdialog]')"))
await jf.ev("document.querySelector('[role=alertdialog] button').click()")
await wait(()=>jf.ev('(await window.retro.getJFlap()).pages.length===1'))
console.log('PASS three-page creation limit and middle-page compaction via UI')

const request = await jf.ev("(async()=>{const s=await window.retro.getJFlap();return {dir:s.dir,revision:s.revision,index:0,page:{type:'text',title:'bad'}}})()")
assert.equal(await pl.ev(`window.retro.saveJFlapText(${JSON.stringify(request)}).then(()=>false,()=>true)`),true)
assert.equal(await jf.ev(`window.retro.saveJFlapText({...${JSON.stringify(request)},page:{type:'text',title:'x'.repeat(61)}}).then(()=>false,()=>true)`),true)
assert.deepEqual(JSON.parse(readFileSync(ud+'-dev/rack.json')).entries[0].custom.pages,[{type:'text',description:'Description only'}])
const shot=await jf.call('Page.captureScreenshot',{format:'png'});writeFileSync(root+'/text.png',Buffer.from(shot.result.data,'base64'))
// Restart main and renderer against the same throwaway profile.
await pl.ev('window.retro.quit()');await new Promise(r=>child.once('exit',r))
for(const ws of sockets)ws.close()
const restart=spawn(electron,['.','--remote-debugging-port=9364','--user-data-dir='+ud,'--ozone-platform=x11'],{cwd:repo+'/app',stdio:'ignore'})
try {
 const album2=await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#album'))))
 await wait(()=>album2.ev('window.retro?.getJFlap().then(s=>s?.eligible)'))
 assert.equal(await album2.ev('(await window.retro.getJFlap()).open'),false)
 // Session eligibility can precede ready-to-show; hidden albums reject toggle IPC.
 await wait(()=>album2.ev("document.visibilityState==='visible'"))
 await album2.ev('window.retro.toggleJFlap()')
 const jf2=await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#jflap'))))
 await wait(()=>jf2.ev("!!document.querySelector('.desc-only')"))
 assert.equal(await jf2.ev("document.querySelector('.jf-text p').textContent"),'Description only')
 await jf2.ev("document.querySelector('[aria-label=\"Clear page 1\"]').click()")
 await wait(()=>jf2.ev("!!document.querySelector('[role=alertdialog]')"))
 await jf2.ev("document.querySelector('[role=alertdialog] button').click()")
 await wait(()=>jf2.ev("!!document.querySelector('.jf-entry')"))
 assert.equal(await jf2.ev('(await window.retro.getJFlap()).pages.length'),0)
 console.log('PASS main/preload sender and length rejection; disk persistence; restart restores folded pages; confirmed clear removes page')
} finally {restart.kill()}
console.log('PROFILE '+root)
} finally {for(const ws of sockets)ws.close();child.kill()}
