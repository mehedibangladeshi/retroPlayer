// Ticket 11: real tagged fixtures through sidecar → album view; run after pnpm build.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const repo=process.cwd(), root=mkdtempSync('/tmp/jflap11-'), ud=root+'/profile', album=root+'/Album'
mkdirSync(album)
const literal='<img src=x onerror="globalThis.lyricInjection=true">'
const text='Copper spool test one\n\nটেপ পরীক্ষা\nテープ試験\n'+literal+'\n'+Array.from({length:60},(_,i)=>'Paper moon test two '+i).join('\n')+'\n'
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anullsrc=r=44100:cl=mono','-t','0.25','-c:a','flac','-metadata','LYRICS='+text,'-metadata','title=Copper spool','-metadata','artist=Tape tester',album+'/01.flac'])
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anullsrc=r=44100:cl=mono','-t','0.25','-c:a','flac','-metadata','title=Paper moon','-metadata','artist=Second tester',album+'/02.flac'])
mkdirSync(ud+'-dev')
writeFileSync(ud+'-dev/rack.json',JSON.stringify({sort:'recent',entries:[{dir:album,text:'Album',image:null,bg:'#333333',ink:'#ffffff',lastUsed:1}]}))
writeFileSync(ud+'-dev/settings.json',JSON.stringify({session:{path:album+'/01.flac',album,index:0,positionMs:0}}))
const electron=execFileSync('node',['-e','console.log(require("electron"))'],{cwd:repo+'/app'}).toString().trim()
const child=spawn(electron,['.','--inspect=9415','--remote-debugging-port=9414','--user-data-dir='+ud,'--ozone-platform=x11'],{cwd:repo+'/app',stdio:['ignore','pipe','pipe']})
let logs='';child.stderr.on('data',b=>logs+=b);child.stdout.on('data',b=>logs+=b)
const sleep = ms=>new Promise(r=>setTimeout(r,ms)), sockets=[]
async function wait(fn) { for(let i=0;i<120;i++){const v=await fn();if(v)return v;await sleep(100)}throw Error('timeout '+logs.slice(-1800)) }
const pages = ()=>fetch('http://localhost:9414/json/list').then(r=>r.json()).catch(()=>[])
async function connect(page){const ws=new WebSocket(page.webSocketDebuggerUrl);sockets.push(ws);await new Promise(r=>ws.addEventListener('open',r));let id=0;const pending=new Map();ws.addEventListener('message',m=>{const d=JSON.parse(m.data);pending.get(d.id)?.(d)});const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});const ev=async expression=>{const r=await call('Runtime.evaluate',{expression:'(async()=>{return ('+expression+')})()',awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r));return r.result?.result?.value};return {ev,call: async (method,params) => method === 'Browser.getWindowForTarget' ? {result:{bounds:await ev('({left:window.screenX,top:window.screenY,width:window.outerWidth,height:window.outerHeight})')}} : call(method,params)}}

try {
const al=await connect(await wait(async()=>(await pages()).find(p=>p.url.endsWith('#album'))))
const pl=await connect(await wait(async()=>(await pages()).find(p=>p.type==='page'&&!p.url.includes('#'))))
await wait(()=>al.ev(`document.querySelectorAll('.al-tab').length===3`))
await al.ev(`Array.from(document.querySelectorAll('.al-tab')).find(b=>b.textContent==='Lyric').click()`)
await wait(()=>al.ev(`document.querySelector('.al-lyrics-plain')?.textContent?.startsWith('Copper spool')`))
assert.equal(await al.ev(`document.querySelector('.al-lyrics-plain').textContent`),text)
assert.equal(await al.ev(`document.querySelector('.al-lyrics-plain img')!==null||globalThis.lyricInjection===true`),false)
assert.deepEqual(await al.ev(`({title:document.querySelector('.al-lyrics-head h2').textContent,artist:document.querySelector('.al-lyrics-head p').textContent})`),{title:'Copper spool',artist:'Tape tester'})
await al.call('Page.bringToFront');await al.call('Emulation.setFocusEmulationEnabled',{enabled:true})
const metrics=await al.ev(`(()=>{const e=document.querySelector('.al-lyrics-plain'),s=getComputedStyle(e);e.focus();return {overflow:s.overflowY,mask:s.maskImage,height:e.clientHeight,scroll:e.scrollHeight,white:s.whiteSpace}})()`)
assert.equal(metrics.overflow,'auto');assert.ok(metrics.mask.includes('64px'));assert.ok(metrics.scroll>metrics.height);assert.equal(metrics.white,'pre-wrap')
await al.call('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End',windowsVirtualKeyCode:35})
await al.call('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End',windowsVirtualKeyCode:35})
await wait(()=>al.ev(`document.querySelector('.al-lyrics-plain').scrollTop>0`))
await al.ev(`(()=>{globalThis.lyricEvents=[];window.retro.onEvent(e=>{if(e.type==='lyrics')lyricEvents.push(e)});return true})()`)
await pl.ev(`(()=>{window.retro.send({v:1,type:'playIndex',index:1});window.retro.send({v:1,type:'pause'});return true})()`)
await wait(()=>al.ev(`document.querySelector('.al-lyrics-head h2')?.textContent==='Paper moon'`))
assert.equal(await al.ev(`document.querySelector('.al-lyrics-head p').textContent`),'Second tester')
assert.equal(await al.ev(`document.querySelector('.al-lyrics-empty b').textContent`),'No lyrics for this track')
await pl.ev(`(()=>{window.retro.send({v:1,type:'playIndex',index:0});window.retro.send({v:1,type:'pause'});return true})()`)
await wait(()=>al.ev(`!!document.querySelector('.al-lyrics-plain')`))
assert.equal(await al.ev(`document.querySelector('.al-lyrics-plain').scrollTop`),0)
await al.ev(`globalThis.beforeReload=true`);await al.call('Page.reload');await wait(()=>al.ev(`!globalThis.beforeReload&&document.querySelectorAll('.al-tab').length===3`))
await al.ev(`Array.from(document.querySelectorAll('.al-tab')).find(b=>b.textContent==='Lyric').click()`)
await wait(()=>al.ev(`!!document.querySelector('.al-lyrics-plain')`))
assert.equal(await al.ev(`document.querySelector('.al-lyrics-plain').textContent`),text)
const shot=await al.call('Page.captureScreenshot',{format:'png'});writeFileSync(root+'/lyrics-plain.png',Buffer.from(shot.result.data,'base64'))
for(const name of ['uslt.mp3','uslt-utf8.mp3','mp4.m4a','vorbis.flac','vorbis.ogg','malformed.mp3','sylt.mp3']) {
 console.log('checking',name)
 const path=repo+'/engine/crates/player-core/tests/fixtures/lyrics/'+name
 await pl.ev(`window.retro.send({v:1,type:'load',path:${JSON.stringify(path)}})`)
 await wait(()=>al.ev(`document.querySelector('.al-lyrics-head h2')?.textContent===${JSON.stringify(name.startsWith('uslt')||name==='malformed.mp3'||name==='sylt.mp3'?name.slice(0,-4):'Copper spool')}`))
 if(name==='malformed.mp3'||name==='sylt.mp3') await wait(()=>al.ev(`!!document.querySelector('.al-lyrics-empty')`))
 else await wait(()=>al.ev(`document.querySelector('.al-lyrics-plain')?.textContent===${JSON.stringify('Copper spool test one\n\nPaper moon test two\nটেপ পরীক্ষা\nテープ試験\n')}`))
}
console.log('PASS real USLT/MP4/FLAC/Ogg delivery, Unicode/stanzas, literal markup, scroll/fades/keyboard, title+artist changes, none replacement, scroll reset, late replay; PROFILE '+root)
} finally {for(const ws of sockets)ws.close();child.kill()}
