// Right-click Cut/Copy/Paste in the J-Flap textarea, via built-app CDP.
// Run from the repo root after pnpm build: node scripts/e2e/jflap-paste.mjs
// Creates a throwaway /tmp/jflap-paste-* profile and .
// No audio device is needed: fixture albums are loaded stopped through the Rust sidecar.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const repo = process.cwd()
const root = mkdtempSync('/tmp/jflap-paste-'), ud = process.argv[3] ? process.argv[3] : root + '/profile', dirs = [root + '/Album A', root + '/Album B']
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
await wait(()=>al.ev('window.retro?.getJFlap().then(s=>s?.eligible)'))
await sleep(800)
await al.ev('window.retro.toggleJFlap()')
const jf = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#jflap'))))
const click = text => jf.ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)});if(!b)throw Error('Missing button '+${JSON.stringify(text)});b.click()})()`)
const input = async (selector,value) => {
 // Input events need the native window focused, not merely a DOM activeElement.
 await jf.call('Page.bringToFront')
 await wait(()=>jf.ev('document.hasFocus()'))
 await wait(()=>jf.ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e || getComputedStyle(e).visibility!=='visible' || e.closest('[inert]'))return false;e.focus();return document.activeElement===e})()`))
 const expected=await jf.ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.setSelectionRange(e.value.length,e.value.length);return (e.value+${JSON.stringify(value)}).slice(0,e.maxLength)})()`)
 await jf.call('Input.insertText',{text:value})
 await wait(()=>jf.ev(`document.querySelector(${JSON.stringify(selector)})?.value===${JSON.stringify(expected)}`))
}
await wait(()=>jf.ev("!!document.querySelector('.jf-entry')"))
await jf.ev("[...document.querySelectorAll('button')].find(b=>b.textContent==='Add text').click()")
await wait(()=>jf.ev("!!document.querySelector('#jf-description')"))
await wait(()=>jf.ev('document.hasFocus()')) // J-Flap opens focused, with no bringToFront
await jf.call('Page.bringToFront')
// X11 focus can lag: retry focusing the textarea (bounded) before inserting.
for(let i=0;i<20&&!await jf.ev("document.hasFocus()&&document.activeElement===document.querySelector('#jf-description')?true:(document.querySelector('#jf-description').focus(),false)");i++)await sleep(100)
await jf.call('Input.insertText',{text:'hello'})
const box=await jf.ev("(()=>{const r=document.querySelector('#jf-description').getBoundingClientRect();return {x:r.x+20,y:r.y+20}})()")
await jf.call('Input.dispatchMouseEvent',{type:'mousePressed',x:box.x,y:box.y,button:'right',clickCount:1})
await jf.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:box.x,y:box.y,button:'right',clickCount:1})
await sleep(800)
// The native popup is not scriptable; the edit-menu click handlers are unit-tested (editMenu.test.ts). Here: focus + the textarea keeps its text.
assert.equal(await jf.ev("document.querySelector('#jf-description').value"),'hello')
assert.equal(await jf.ev('document.hasFocus()'),true)
console.log('PASS J-Flap opens focused; right-click in the textarea leaves it editable')
} finally { for(const ws of sockets)ws.close();child.kill() }
