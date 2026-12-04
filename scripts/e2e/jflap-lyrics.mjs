// Ticket 10: lyrics empty view, replay and tab independence via CDP.
// Run from the repo root after pnpm build: node scripts/e2e/jflap-lyrics.mjs
// Creates a throwaway /tmp/jflap10-* profile and saves lyrics-none.png there.
// No audio device is needed: fixture albums are loaded stopped through the Rust sidecar.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, unlinkSync } from 'node:fs'
import assert from 'node:assert/strict'
const repo = process.cwd()
const root = mkdtempSync('/tmp/jflap10-'), ud = root + '/profile', dirs = [root + '/Album A', root + '/Album B', root + '/No cover']
for (const dir of dirs) { mkdirSync(dir); copyFileSync(repo + '/engine/crates/player-core/tests/fixtures/sine_440hz_250ms_44100_mono.wav', dir + '/01.wav') }
for (const [i, dir] of dirs.slice(0,2).entries()) execFileSync('magick', ['-size', '96x96', i ? 'xc:blue' : 'xc:red', dir + '/cover.png'])
for (const dir of dirs) {
  execFileSync('ffmpeg', ['-v', 'error', '-i', dir+'/01.wav', '-map_metadata', '-1', '-metadata', 'title=Copper spool', '-metadata', 'artist=Tape tester', dir+'/01.flac'])
  unlinkSync(dir+'/01.wav')
}
mkdirSync(ud + '-dev')
writeFileSync(ud + '-dev/rack.json', JSON.stringify({ sort: 'recent', entries: dirs.map(dir => ({ dir, text: dir, image: null, bg: '#333333', ink: '#ffffff', lastUsed: 1, custom: { pages: [{type:'text',title:'Album notes'}, {type:'text',description:'Second page'}], spineColor:'#112233' } })) }))
writeFileSync(ud + '-dev/settings.json', JSON.stringify({ session: { path: dirs[0]+'/01.flac', album: dirs[0], index: 0, positionMs: 0 } }))
const electron = execFileSync('node',['-e','console.log(require("electron"))'],{cwd:repo+'/app'}).toString().trim()
const child = spawn(electron,['.','--inspect=9405','--remote-debugging-port=9404','--user-data-dir='+ud,'--ozone-platform=x11'],{cwd:repo+'/app',stdio:['ignore','pipe','pipe']})
let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.on('data',b=>logs+=b)
const sleep = ms=>new Promise(r=>setTimeout(r,ms)), sockets=[]
async function wait(fn) { for(let i=0;i<120;i++){const v=await fn();if(v)return v;await sleep(100)}throw Error('timeout '+logs.slice(-1800)) }
const pages = ()=>fetch('http://localhost:9404/json/list').then(r=>r.json()).catch(()=>[])
async function connect(page){const ws=new WebSocket(page.webSocketDebuggerUrl);sockets.push(ws);await new Promise(r=>ws.addEventListener('open',r));let id=0;const pending=new Map();ws.addEventListener('message',m=>{const d=JSON.parse(m.data);pending.get(d.id)?.(d)});const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});const ev=async expression=>{const r=await call('Runtime.evaluate',{expression:'(async()=>{return ('+expression+')})()',awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r));return r.result?.result?.value};return {ev,call: async (method,params) => method === 'Browser.getWindowForTarget' ? {result:{bounds:await ev('({left:window.screenX,top:window.screenY,width:window.outerWidth,height:window.outerHeight})')}} : call(method,params)}}

try {
const al = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#album'))))
const pl = await connect(await wait(async()=> (await pages()).find(p=>p.type==='page'&&!p.url.includes('#'))))
const main = await connect(await wait(async()=>fetch('http://localhost:9405/json/list').then(r=>r.json()).then(p=>p[0]).catch(()=>null)))
await main.ev(`(()=>{globalThis.jfElectron=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');return true})()`)
await wait(()=>al.ev('window.retro?.getJFlap().then(s=>s?.eligible)'))
const tab = label => al.ev(`Array.from(document.querySelectorAll('.al-tab')).find(b=>b.textContent===${JSON.stringify(label)}).click()`)
const view = () => al.ev(`({title:document.querySelector('.al-lyrics-head h2')?.textContent,artist:document.querySelector('.al-lyrics-head p')?.textContent, message:document.querySelector('.al-lyrics-empty b')?.textContent,hint:document.querySelector('.al-lyrics-empty span')?.textContent,kind:document.querySelector('.al-lyrics')?.dataset.kind})`)
await wait(()=>al.ev(`document.querySelectorAll('.al-tab').length===3`))
await tab('Lyric')
await wait(async()=> (await view()).title==='Copper spool')
assert.deepEqual(await view(), {title:'Copper spool',artist:'Tape tester',message:'No lyrics for this track',hint:'Paste lyrics or import a .lrc / .txt file',kind:'none'})
await tab('J-Flap')
const jf = await connect(await wait(async()=> (await pages()).find(p=>p.url.endsWith('#jflap'))))
await wait(()=>jf.ev('window.retro.getJFlap().then(s=>s.open)'))
assert.equal((await view()).kind,'none')
await tab('Cassette Box');assert.equal(await al.ev(`!!document.querySelector('.al-lyrics')`),false)
assert.equal(await jf.ev('window.retro.getJFlap().then(s=>s.open)'),true)
await tab('Lyric');assert.equal((await view()).kind,'none')
await al.call('Page.reload');await wait(()=>al.ev(`!!document.querySelector('.al-tab')`));await tab('Lyric')
await wait(async()=> (await view()).title==='Copper spool')
assert.equal((await view()).message,'No lyrics for this track')
// Observe actual sidecar reset delivery to the album after a same-path reload.
await al.ev(`(()=>{globalThis.lyricEvents=[];window.retro.onEvent(e=>{if(e.type==='lyrics'&&e.loadId!==lyricEvents.at(-1)?.loadId)lyricEvents.push(e)});return true})()`)
for(let i=0;i<2;i++) {
 await pl.ev(`window.retro.send({v:1,type:'loadAlbum',path:${JSON.stringify(dirs[0])},play:false})`)
 await wait(()=>al.ev(`lyricEvents.length===${i+1}`))
}
const events=await al.ev('lyricEvents');assert.equal(events[0].path,events[1].path);assert.ok(events[1].loadId>events[0].loadId)
assert.equal(events[1].lyrics.kind,'none')
// A renderer opening/reloading late gets the cached current lyric event.
await al.ev(`(()=>{globalThis.replayed=[];window.retro.onEvent(e=>{if(e.type==='lyrics')replayed.push(e)});return true})()`)
await main.ev(`(()=>{const w=jfElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('#album'));w.webContents.emit('did-finish-load');return true})()`)
await wait(()=>al.ev('replayed.length>0'));assert.deepEqual((await al.ev('replayed'))[0],events[1])
// J-Flap's generic engine-command IPC remains unauthorized.
await al.ev(`(()=>{globalThis.positions=[];window.retro.onEvent(e=>{if(e.type==='state')positions.push(e.positionMs)});return true})()`)
await jf.ev(`window.retro.send({v:1,type:'seek',positionMs:100})`);await sleep(300)
assert.deepEqual(await al.ev('positions'),[])
const shot=await al.call('Page.captureScreenshot',{format:'png'});writeFileSync(root+'/lyrics-none.png',Buffer.from(shot.result.data,'base64'))
console.log('PASS exact empty text/hint and title, LYRIC/CASSETTE BOX switching, independent flap, same-path load identities, cached late-window replay, unauthorized J-Flap seek')
console.log('PROFILE '+root)
} finally {for(const ws of sockets)ws.close();child.kill()}
