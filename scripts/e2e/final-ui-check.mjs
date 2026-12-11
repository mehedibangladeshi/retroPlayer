// Final integration check: J-Flap, album window, rack search, playlist heading, over CDP. Run after `pnpm build`, from the repo root:
//   node scripts/e2e/final-ui-check.mjs <abs throwaway profile> <abs screenshot dir>
// Needs ffmpeg (tagged fixtures) and a display. Plays nothing (albums load stopped).
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'

const repo = process.cwd()
const [ud, shots] = process.argv.slice(2)
if (!ud || !shots) throw Error('usage: final-ui-check.mjs <profile> <shotsDir>')
const PORT = 9460
mkdirSync(shots, { recursive: true })
rmSync(ud + '-dev', { recursive: true, force: true })
const albums = ud + '-albums'
rmSync(albums, { recursive: true, force: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
let fails = 0
const check = (name, ok, info) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info === undefined ? '' : ' ' + JSON.stringify(info)}`) }
const guard = async (name, fn) => { try { await fn() } catch (e) { fails++; console.log(`FAIL ${name} script error: ${String(e.message).slice(0, 300)}`) } }

// Seed 30 albums. 0: synced lyrics; 1: very long tags + date; others empty folders.
const lrc = Array.from({ length: 36 }, (_, i) => `[${String(Math.floor((i * 2 + 1) / 60)).padStart(2, '0')}:${String((i * 2 + 1) % 60).padStart(2, '0')}]Copper spool line ${i}`).join('\n')
const flac = (file, meta) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '80', '-c:a', 'flac', ...Object.entries(meta).flatMap(([k, v]) => ['-metadata', `${k}=${v}`]), file])
const dirs = Array.from({ length: 30 }, (_, i) => `${albums}/a${i}`)
dirs.forEach(d => mkdirSync(d, { recursive: true }))
flac(dirs[0] + '/01.flac', { title: 'Copper spool', artist: 'Tape tester', LYRICS: lrc })
flac(dirs[0] + '/02.flac', { title: 'Paper moon', artist: 'Tape tester' })
flac(dirs[7] + '/01.flac', { title: 'Seven', artist: 'Artist 7', album: 'Album 7' })
flac(dirs[25] + '/01.flac', { title: 'TwentyFive', artist: 'Artist 25', album: 'Album 25' })
const longArtist = 'The Extraordinarily Long Named Philharmonic Ensemble of Somewhere Far Away '.repeat(2).trim()
const longTitle = 'An Equally Interminable Album Title That Keeps Going And Going Without Any End In Sight'
for (const n of ['01', '02']) flac(`${dirs[1]}/${n}.flac`, { title: 'Song ' + n, artist: longArtist, album: longTitle, album_artist: longArtist, date: '2019' })
const w5 = ['Supercalifragilistic', 'Antidisestablishment', 'Counterrevolutionary', 'Electroencephalograph', 'Incomprehensibilities']
for (const n of ['01', '02']) flac(`${dirs[28]}/${n}.flac`, { title: 'Song ' + n, artist: w5.join(' '), album: w5.slice().reverse().join(' '), album_artist: w5.join(' ') })
mkdirSync(ud + '-dev', { recursive: true })
writeFileSync(ud + '-dev/rack.json', JSON.stringify({ sort: 'recent', entries: dirs.map((dir, i) => ({ dir, text: i === 0 ? 'Artist 0 - Album Zero (2020)' : `Artist ${i} - Album ${i} (2020)`, image: null, bg: '#7a3b2e', ink: '#ffffff', lastUsed: 1000 + i })) }))
writeFileSync(ud + '-dev/settings.json', JSON.stringify({ session: { path: dirs[0] + '/01.flac', album: dirs[0], index: 0, positionMs: 0 } }))

const electron = execFileSync('node', ['-e', 'console.log(require("electron"))'], { cwd: repo + '/app' }).toString().trim()
let child = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, '--user-data-dir=' + ud, '--ozone-platform=x11'], { cwd: repo + '/app', stdio: 'ignore' })
const sockets = []
const pages = () => fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()).catch(() => [])
async function wait(fn, n = 100) { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(100) } throw Error('timeout ' + fn.toString().slice(0, 90)) }
const find = hash => wait(async () => (await pages()).find(p => hash ? p.url.endsWith('#' + hash) : p.type === 'page' && !p.url.includes('#')))
async function connect(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl); sockets.push(ws)
  await new Promise(r => ws.addEventListener('open', r))
  let id = 0; const pending = new Map()
  ws.addEventListener('message', m => { const d = JSON.parse(m.data); pending.get(d.id)?.(d) })
  const call = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  const ev = async expr => { const r = await call('Runtime.evaluate', { expression: '(async()=>{return (' + expr + ')})()', awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value }
  const mouse = (type, x, y, clickCount = 0) => call('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount })
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, 1); await mouse('mouseReleased', x, y, 1) }
  const key = async (k, code, vk) => { await call('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk }); await call('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }) }
  const shot = async name => { const s = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${shots}/${name}.png`, Buffer.from(s.result.data, 'base64')) }
  const centre = sel => ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  return { ev, call, mouse, click, key, shot, centre }
}
const tabRect = (al, i) => al.ev(`(()=>{const r=document.querySelectorAll('.al-tab')[${i}].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)

try {
  const al = await connect(await find('album'))
  const pl = await connect(await find(''))
  await wait(() => al.ev(`document.querySelectorAll('.al-tab').length===3`))
  await wait(() => al.ev('window.retro.getJFlap().then(s=>s?.eligible)'))
  await sleep(1000)

  // ---------- B. Album window ----------
  await guard('B', async () => {
    await al.call('Page.bringToFront')
    const hide = () => al.ev(`[...document.querySelectorAll('.al-coveredit')].map(b=>{const s=getComputedStyle(b);return {op:+s.opacity,pe:s.pointerEvents}})`)
    for (const [name, i] of [['J-Flap tab', 1], ['Lyric tab', 2]]) {
      const p = await tabRect(al, i); await al.mouse('mouseMoved', p.x, p.y); await sleep(500)
      const st = await hide()
      check(`B ${name} hover: cover edit buttons hidden`, st.length > 0 && st.every(s => s.op === 0 || s.pe === 'none'), st)
      const hit = await al.ev(`document.elementFromPoint(${p.x},${p.y}).className`)
      check(`B ${name} hover: tab itself is hit (no overlay/dot over it)`, /al-tab/.test(hit), hit)
      if (i === 1) await al.shot('B-hover-jflap-tab')
    }
    const c = await al.centre('.al-cover-controls')
    await al.mouse('mouseMoved', c.x, c.y); await sleep(500)
    const vis = await hide()
    check('B cover hover: edit buttons visible', vis.some(s => s.op > 0.5), vis)
    const hit = await al.ev(`document.elementFromPoint(${c.x},${c.y}).className||document.elementFromPoint(${c.x},${c.y}).tagName`)
    console.log('INFO B elementFromPoint at cover centre =', JSON.stringify(hit), '(overlay is inert artwork behind; buttons only at bottom-right)')
    const bb = await al.ev(`[...document.querySelectorAll('.al-coveredit')].map(b=>{const r=b.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width)}})`)
    const cr = await al.ev(`(()=>{const r=document.querySelector('.al-cover-controls').getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}})()`)
    console.log('INFO B overlay rect', JSON.stringify(cr), 'buttons', JSON.stringify(bb))
    await al.shot('B-hover-cover')
    // Synced lyrics A+
    await al.mouse('mouseMoved', 5, 5)
    await al.ev(`[...document.querySelectorAll('.al-tab')].find(b=>b.textContent==='Lyric').click()`)
    await wait(() => al.ev(`!!document.querySelector('.al-lyrics-sync')`))
    await al.ev(`window.retro.send({v:1,type:'seek',positionMs:21500})`)
    await wait(() => al.ev(`document.querySelector('.al-lyric-line.cur')?.textContent==='Copper spool line 10'`))
    const fs = () => al.ev(`parseFloat(getComputedStyle(document.querySelector('.al-lyric-line.cur')).fontSize)`)
    const f0 = await fs()
    await al.ev(`document.querySelector('[aria-label="Larger lyrics"]').click()`); await sleep(400)
    const f1 = await fs()
    check('B synced lyrics: A+ grows current line font-size', f1 > f0, { before: f0, after: f1 })
    await al.shot('B-lyrics-aplus')
    await al.ev(`document.querySelector('[aria-label="Smaller lyrics"]').click()`)
    await al.ev(`[...document.querySelectorAll('.al-tab')].find(b=>b.textContent==='Cassette Box').click()`)
    await sleep(300)
  })

  // ---------- A. J-Flap ----------
  await guard('A', async () => {
    await al.ev('window.retro.toggleJFlap()')
    const jf = await connect(await find('jflap'))
    await wait(() => jf.ev(`!!document.querySelector('.jf-entry')`))
    await sleep(800)
    const focus = await jf.ev('document.hasFocus()')
    let top = 'n/a'
    try { top = execFileSync('xdotool', ['getactivewindow', 'getwindowname'], { env: { ...process.env, DISPLAY: process.env.DISPLAY || ':0' }, timeout: 3000 }).toString().trim() } catch { top = 'xdotool unavailable' }
    check('A1 J-Flap has focus after opening (document.hasFocus)', focus === true, { focus, activeWindow: top })
    const border = await jf.ev(`(()=>{const s=document.querySelector('.jf-stage'),sc=document.querySelector('.jf-scroll').getBoundingClientRect();return {var:getComputedStyle(s).getPropertyValue('--jf-border'),left:sc.left,right:innerWidth-sc.right,top:sc.top-26}})()`)
    check('A2 flap border measures 3px', border.var.trim() === '3px' && border.left === 3 && Math.round(border.right) === 3 && border.top === 3, border)
    // Add a text page with 1200-char (multi-line) description
    await jf.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Add text').click()`)
    await wait(() => jf.ev(`!!document.querySelector('#jf-title')`))
    await jf.call('Page.bringToFront')
    await jf.ev(`document.querySelector('#jf-description').focus()`)
    const line = 'Long line of description text that fills the page. '
    const body = (line.repeat(30) + '\n').repeat(2).slice(0, 1201)
    await jf.call('Input.insertText', { text: body })
    await sleep(300)
    const dl = await jf.ev(`({len:document.querySelector('#jf-description').value.length,max:document.querySelector('#jf-description').maxLength})`)
    check('A10 description accepts 1200 and rejects 1201st char', dl.len === 1200 && dl.max === 1200, dl)
    await jf.ev(`document.querySelector('#jf-title').focus()`)
    await jf.call('Input.insertText', { text: 'Final title' })
    const sizeOf = sel => `parseFloat(getComputedStyle(document.querySelector(${JSON.stringify(sel)})).fontSize)`
    const edit = await jf.ev(`({ta:${sizeOf('#jf-description')},inp:${sizeOf('#jf-title')},btn:${sizeOf('.jf-editor .jf-btn')},label:${sizeOf('.jf-field label')},taOv:getComputedStyle(document.querySelector('#jf-description')).overflowY,taScroll:[document.querySelector('#jf-description').scrollHeight,document.querySelector('#jf-description').clientHeight],body:getComputedStyle(document.querySelector('.jf-stage')).getPropertyValue('--jf-body'),btnv:getComputedStyle(document.querySelector('.jf-stage')).getPropertyValue('--jf-btn-font')})`)
    await jf.shot('A-edit-page')
    await jf.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Save').click()`)
    await wait(() => jf.ev(`!!document.querySelector('.jf-text.both')`))
    await sleep(600)
    const view = () => jf.ev(`({p:${sizeOf('.jf-text p')},h3:${sizeOf('.jf-text h3')},btn:${sizeOf('.jf-tools .jf-btn')},body:getComputedStyle(document.querySelector('.jf-stage')).getPropertyValue('--jf-body'),title:getComputedStyle(document.querySelector('.jf-stage')).getPropertyValue('--jf-title'),ov:getComputedStyle(document.querySelector('.jf-text')).overflowY,sh:document.querySelector('.jf-text').scrollHeight,ch:document.querySelector('.jf-text').clientHeight})`)
    const v0 = await view()
    await jf.shot('A-view-page')
    check('A3 Edit and View body sizes equal the scale', edit.ta === v0.p && edit.inp === v0.p && v0.p === parseFloat(v0.body), { edit, view: v0 })
    check('A3 Edit and View button sizes equal', edit.btn === v0.btn && v0.btn === parseFloat(edit.btnv), { editBtn: edit.btn, viewBtn: v0.btn, scale: edit.btnv })
    check('A10 long text scrolls (View)', v0.sh > v0.ch && /auto|scroll/.test(v0.ov), v0)
    check('A10 long text scrolls (Edit textarea)', edit.taScroll[0] > edit.taScroll[1] && /auto|scroll/.test(edit.taOv), { scroll: edit.taScroll, ov: edit.taOv })
    // A+ / A-
    await jf.ev(`document.querySelector('[aria-label="Larger text"]').click()`); await sleep(400)
    const v1 = await view()
    await jf.ev(`document.querySelector('[aria-label="Edit page 1"]').click()`)
    await wait(() => jf.ev(`!!document.querySelector('#jf-description')`)); await sleep(300)
    const e1 = await jf.ev(`({ta:${sizeOf('#jf-description')},btn:${sizeOf('.jf-editor .jf-btn')}})`)
    check('A6 A+ changes both pages (View and Edit use the new step)', v1.p > v0.p && e1.ta === v1.p && e1.btn > edit.btn, { v0: v0.p, v1: v1.p, editAfter: e1 })
    await jf.ev(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Cancel').click()`)
    await jf.ev(`document.querySelector('[aria-label="Smaller text"]').click()`); await sleep(200)
    await jf.ev(`document.querySelector('[aria-label="Smaller text"]').click()`); await sleep(400)
    const v2 = await view()
    check('A6 A- shrinks', v2.p < v0.p, { v0: v0.p, v2: v2.p })
    const stepSaved = await al.ev(`window.retro.getFlapTextSize()`)
    // reopen
    await al.ev('window.retro.toggleJFlap()'); await sleep(1200)
    await al.ev('window.retro.toggleJFlap()')
    const jf2 = await connect(await wait(async () => (await pages()).find(p => p.url.endsWith('#jflap'))))
    await wait(() => jf2.ev(`!!document.querySelector('.jf-text')`)); await sleep(800)
    const p2 = await jf2.ev(`parseFloat(getComputedStyle(document.querySelector('.jf-text p')).fontSize)`)
    check('A6 text size persists after reopening', p2 === v2.p, { saved: stepSaved, reopened: p2, expected: v2.p })
    const mv = await jf2.ev(`[...document.querySelectorAll('.jf-move')].map(b=>{const s=getComputedStyle(b),r=b.getBoundingClientRect();return {w:r.width,h:r.height,color:s.color}})`)
    const bright = c => { const n = c.match(/\d+/g).map(Number); return (n[0] + n[1] + n[2]) / 3 >= 200 }
    check('A page-move arrows >= 24px and bright', mv.length === 2 && mv.every(m => m.w >= 24 && m.h >= 24 && bright(m.color)), mv)
    const act = await jf2.ev('document.hasFocus()')
    console.log('INFO A reopened hasFocus =', act)
    await al.ev('window.retro.toggleJFlap()'); await sleep(1200)
  })

  // ---------- D. Playlist ----------
  await guard('D', async () => {
    await pl.ev('window.retro.showPlaylist()')
    const pw = await connect(await find('playlist'))
    await pl.ev(`window.retro.send({v:1,type:'loadAlbum',path:${JSON.stringify(dirs[1])},play:false})`)
    await wait(() => pw.ev(`document.querySelector('.pl-heading')?.textContent.includes('Extraordinarily')`))
    await sleep(800)
    const m = await pw.ev(`(()=>{const h=document.querySelector('.pl-heading'),r=document.querySelector('.pl-rows'),hr=h.getBoundingClientRect(),rr=r.getBoundingClientRect(),cs=getComputedStyle(h);const lh=parseFloat(cs.lineHeight);const pad=parseFloat(cs.paddingBottom)+parseFloat(cs.borderBottomWidth);return {text:h.textContent,lines:Math.round((hr.height-pad)/lh),hb:hr.bottom,rt:rr.top,hh:hr.height,lh,pad,scrollTrunc:h.scrollHeight>h.clientHeight+1}})()`)
    check('D heading wraps to 1-3 lines (long text -> 3)', m.lines >= 2 && m.lines <= 3, m)
    check('D heading has no year', !/\b(19|20)\d\d\b/.test(m.text), m.text)
    check('D list not overlapped by heading (heading bottom <= list top)', m.hb <= m.rt + 1, { headingBottom: m.hb, listTop: m.rt })
    await pw.shot('D-playlist')
  })

  // ---------- D2. Playlist heading clamps at 3 lines ----------
  await guard('D2', async () => {
    const pw = await connect(await find('playlist'))
    await pl.ev(`window.retro.send({v:1,type:'loadAlbum',path:${JSON.stringify(dirs[28])},play:false})`)
    await wait(() => pw.ev(`document.querySelector('.pl-heading')?.textContent.includes('Supercalifragilistic')`))
    await sleep(800)
    const m = await pw.ev(`(()=>{const h=document.querySelector('.pl-heading'),t=document.querySelector('.pl-heading-text'),cs=getComputedStyle(t),lh=parseFloat(cs.lineHeight),hr=h.getBoundingClientRect(),tr=t.getBoundingClientRect(),rr=document.querySelector('.pl-rows').getBoundingClientRect();return {lh,client:t.clientHeight,scroll:t.scrollHeight,ov:cs.overflowY,clamp:cs.webkitLineClamp,textBottom:tr.bottom,headingBottom:hr.bottom,rowsTop:rr.top}})()`)
    check('D2 text needs 4+ lines (scrollHeight >= 4 line-heights)', m.scroll >= 4 * m.lh - 2, m)
    check('D2 only 3 lines visible (clientHeight == 3 line-heights, overflow hidden, clamp 3)', Math.abs(m.client - 3 * m.lh) <= 2 && m.ov === 'hidden' && m.clamp === '3', m)
    check('D2 visible text ends above the list', m.textBottom <= m.rowsTop + 1 && m.headingBottom <= m.rowsTop + 1, m)
    await pw.shot('D2-playlist-long')
  })

  // ---------- C. Rack ----------
  await guard('C', async () => {
    const rk = await connect(await find('rack'))
    await wait(() => rk.ev(`document.querySelectorAll('.rk-spine').length>0`))
    await rk.call('Page.bringToFront')
    const count = () => rk.ev(`document.querySelectorAll('.rk-spine').length`)
    const full = await count()
    const texts = await rk.ev(`[...document.querySelectorAll('.rk-spine-text')].map(e=>e.textContent)`)
    check("C spine text has no '(YYYY)' year", texts.length > 0 && texts.every(t => !/\(\d{4}\)/.test(t)), texts.slice(0, 3))
    const openSearch = async () => { const c = await rk.centre('[aria-label="Search rack"]'); await rk.click(c.x, c.y); await wait(() => rk.ev(`!!document.querySelector('.rk-search input')`)) }
    const type = async t => { await rk.ev(`document.querySelector('.rk-search input').focus()`); await rk.call('Input.insertText', { text: t }); await sleep(400) }
    const searching = () => rk.ev(`!!document.querySelector('.rk-search input')`)
    await openSearch(); await type('Artist 25 ')
    const filt = await count()
    check('C search filters spines', filt === 1 && full > 1, { full, filtered: filt })
    await rk.shot('C-rack-filtered')
    // click filtered spine: action fires, list restored only after
    const sp = await rk.centre('.rk-spine')
    const still = await searching()
    await rk.click(sp.x, sp.y)
    const acted = await wait(() => rk.ev(`!!document.querySelector('.rk-preview, .rk-spine.previewing')`), 30).catch(() => false)
    await sleep(300)
    const restored = await count(), s2 = await searching()
    check('C click filtered spine fires its action (preview opened)', !!acted, { stillFilteredBeforeClick: still })
    check('C list restored after the click (search closed, full list)', still && !s2 && restored > 1, { searching: s2, count: restored })
    await rk.shot('C-rack-after-click')
    await rk.key('Escape', 'Escape', 27); await sleep(300) // close any preview
    // Esc / x / outside
    const modes = [
      ['Esc', async () => { await rk.ev(`document.querySelector('.rk-search input').focus()`); await rk.key('Escape', 'Escape', 27) }],
      ['x button', async () => { const c = await rk.centre('[aria-label="Close search"]'); await rk.click(c.x, c.y) }],
      ['click outside', async () => { await rk.click(5, 5) }]
    ]
    for (const [name, act] of modes) {
      if (!(await searching())) await openSearch()
      await type('Artist 25 ')
      const n1 = await count()
      console.log('INFO C modes pre', name, JSON.stringify(await rk.ev(`({left:document.querySelector('.rk-shelf').scrollLeft,sw:document.querySelector('.rk-shelf').scrollWidth,cw:document.querySelector('.rk-shelf').clientWidth,none:!!document.querySelector('.rk-no-matches'),val:document.querySelector('.rk-search input')?.value,prev:!!document.querySelector('.rk-preview')})`)))
      await act(); await sleep(500)
      const n2 = await count(), s = await searching()
      check(`C ${name} restores the full list`, n1 === 1 && !s && n2 > 1, { filtered: n1, after: n2, searching: s })
    }
  })
  // ---------- C2. Search reaches a spine beyond the rendered window ----------
  await guard('C2', async () => {
    const rk = await connect(await find('rack'))
    await rk.call('Page.bringToFront')
    await wait(() => rk.ev(`document.querySelectorAll('.rk-spine').length>0`))
    const rendered = await rk.ev(`[...document.querySelectorAll('.rk-spine-text')].map(e=>e.textContent)`)
    for (const term of ['Artist 3 ', 'Artist 4 ', 'Artist 29']) {
      if (!(await rk.ev(`!!document.querySelector('.rk-search input')`))) { const c = await rk.centre('[aria-label="Search rack"]'); await rk.click(c.x, c.y); await wait(() => rk.ev(`!!document.querySelector('.rk-search input')`)) }
      await rk.ev(`document.querySelector('.rk-search input').focus()`); await rk.call('Input.insertText', { text: term }); await sleep(500)
      const n = await rk.ev(`document.querySelectorAll('.rk-spine').length`)
      const sp = await rk.centre('.rk-spine')
      await rk.click(sp.x, sp.y)
      const opened = await wait(() => rk.ev(`!!document.querySelector('.rk-preview, .rk-spine.previewing')`), 30).catch(() => false)
      check(`C2 search '${term}' (rendered initially: ${rendered.some(t => t.includes(term))}) -> spine clickable, preview opens`, n === 1 && !!opened, { matches: n, opened })
      await rk.shot('C2-' + term.replace(/\W/g, ''))
      await rk.key('Escape', 'Escape', 27); await sleep(400)
    }
  })

  // ---------- R. Reset player, relaunch with same profile ----------
  await guard('R', async () => {
    await pl.ev(`window.retro.send({v:1,type:'loadAlbum',path:${JSON.stringify(dirs[0])},play:false})`)
    await wait(() => pl.ev(`!document.querySelector('.cp-title').classList.contains('empty')`))
    await sleep(1500)
    await pl.ev(`window.retro.send({v:1,type:'unload'})`) // same path as the menu's Reset player (see player-menu.mjs)
    await wait(() => pl.ev(`document.querySelector('.cp-title').classList.contains('empty')`))
    await sleep(1000)
    child.kill(); await sleep(1500)
    child = spawn(electron, ['.', `--remote-debugging-port=${PORT}`, '--user-data-dir=' + ud, '--ozone-platform=x11'], { cwd: repo + '/app', stdio: 'ignore' })
    const p2 = await connect(await find(''))
    await wait(() => p2.ev(`!!document.querySelector('.cp-title')`)); await sleep(2000)
    const u = await p2.ev(`({empty:document.querySelector('.cp-title').classList.contains('empty'),time:document.querySelector('.cp-time')?.textContent??null,playDisabled:document.querySelector('.cp-btn[aria-label=play]').disabled,np:null})`)
    const np = await p2.ev(`window.retro.getRack().then(r=>r.nowPlaying??null)`)
    check('R relaunch after Reset restores nothing (empty, no time, Play disabled, nothing playing)', u.empty && u.time === null && u.playDisabled && np == null, { ...u, np })
  })
} catch (e) {
  fails++; console.log('FAIL script error', String(e.message).slice(0, 400))
} finally {
  for (const ws of sockets) try { ws.close() } catch {}
  child.kill()
  console.log(fails ? `${fails} FAILED` : 'all passed')
  process.exit(0)
}
