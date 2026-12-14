// Shared helpers for the mockup pages. Plain JS, no build: pages load it with <script src="mock.js">.
const TABS = ['Cassette Box', 'J-Flap', 'Lyric'] // labels as shipped in AlbumView.tsx
const LINES = ['Neon on the water, we keep driving', 'Every light behind us turns to gold', 'Counting mile posts in the rain', 'Radio hum and a borrowed coat', 'Hold the tape a little longer now', 'Rewind the night and let it play', 'Static on the radio, a quiet crown', 'Say the words before the morning comes', 'Leave the dial where the signal ends']
const CUR = 4
// Per-variant geometry in design px. cover = art rect; frame = true keeps the baked top-layer frame.
const GEO = {
  cur: { cover: [82.5, 84.5, 770], css: '§ .t0{left:74.5px}§ .t1{left:212.5px}§ .t2{left:350.5px}' }, // verbatim ALBUM.TABS + (4, 5)
  a1: { cover: [82.5, 84.5, 770], css: '§ .tab{top:886px;height:38px;width:150px}§ .t0{left:226px}§ .t1{left:396px}§ .t2{left:566px}' },
  a2: { cover: [82.5, 84.5, 770], css: '§ .bar{position:absolute;left:82.5px;top:882px;width:770px;height:44px;border-radius:9px;background:#25272c;box-shadow:inset 0 2px 5px #0008,0 0 0 1px #3a3d44}§ .tab{top:889px;height:32px;width:248px;box-shadow:none}§ .t0{left:88.5px}§ .t1{left:342.5px}§ .t2{left:596.5px}§ .tab:not([aria-pressed=true]){background:#373a41;box-shadow:0 1px 2px #0006}' },
  a3: { cover: [66, 100, 736], rail: true, css: '§ .tab{width:48px;height:236px;left:838px;writing-mode:vertical-rl;transform:rotate(180deg)}§ .tab:active{transform:rotate(180deg)}§ .t0{top:100px!important}§ .t1{top:350px!important}§ .t2{top:600px!important}§ .tab[aria-pressed=true]::after{left:auto;right:auto;top:auto;bottom:auto;left:6px;top:50%;width:2px;height:30px;margin:-15px 0 0}§ .rframe{position:absolute;left:54px;top:88px;width:760px;height:760px;border:1px solid #5a5d67;border-radius:8px;background:#2a2c33}' },
  a4: { cover: [82.5, 84.5, 770], css: '§ .tab{top:793px;height:38px;width:136px;background:#1b1c20e6;backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px #ffffff26,0 2px 6px #0008;border-radius:19px;font-size:13px}§ .tab[aria-pressed=true]{background:#0d0e10f2}§ .t0{left:106.5px}§ .t1{left:252.5px}§ .t2{left:398.5px}' },
}

const ICON = '<svg viewBox="0 0 29 29" width="29" height="29"><rect width="29" height="29" rx="3" fill="#3a3d46"/><path d="M8 20h13" stroke="#8c8f99" stroke-width="1.5"/></svg>'
const X = '<svg viewBox="0 0 29 29" width="29" height="29"><rect width="29" height="29" rx="3" fill="#3a3d46"/><path d="M9 9l11 11M20 9L9 20" stroke="#8c8f99" stroke-width="1.5"/></svg>'

/** state: 'cover' | 'lyrics' | 'nolyrics'. themeStyle: CSS variables for the lyrics page. k: scale (0.4 = 375px). */
function albumWindow(v, state, themeStyle, accent, k = 0.4) {
  const g = GEO[v]; const [x, y, s] = g.cover
  const lyr = state !== 'cover'
  // As shipped: the pressed plate follows the mode (Cassette Box on the cover, Lyric on lyrics).
  const tabs = TABS.map((t, i) => `<button class="tab t${i}" ${i === (lyr ? 2 : 0) ? 'aria-pressed="true"' : ''}>${t}</button>`).join('')
  const head = '<div class="lyr-head"><h3>Neon Tape</h3><p>The Dial Tones</p></div>'
  const body = state === 'lyrics'
    ? `${head}<div class="lyr-body"><div class="lyr-lines">${LINES.map((l, i) => `<div class="${i < CUR ? 'past' : i === CUR ? 'cur' : ''}">${l}</div>`).join('')}</div></div><div class="lyr-size"><i>A−</i><i>A+</i></div>`
    : `${head}<div class="lyr-body"><div class="lyr-empty"><b>No lyrics yet</b><span>Paste synced or plain lyrics for this track.</span><i>Add lyrics</i></div></div>`
  const top = '<img class="layer" src="assets/album-top.png"' + (g.rail ? ' style="clip-path:inset(0 0 94% 0)"' : '') + '>'
  return `<div class="al-wrap" style="--k:${k}"><div class="al al-${v}" style="--accent:${accent || '#42c3e6'}"><style>${g.css.replace(/§/g, '.al-' + v)}</style>
    <img class="layer" src="assets/album-base.png">${g.rail ? '<div class="rframe"></div>' : ''}
    ${lyr ? '' : `<div class="cover" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px"><img src="assets/cover.svg" alt="Cover"></div>`}
    ${lyr ? `<div class="lyr" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;${themeStyle || ''}">${body}</div>` : ''}
    ${top}${v === 'a2' ? '<div class="bar"></div>' : ''}${tabs}
  </div></div>`
}

function ratio(a, b) {
  const lum = c => { const n = parseInt(c.slice(1), 16); return [16, 8, 0].map(sh => ((n >> sh) & 255) / 255).map(u => u <= .03928 ? u / 12.92 : ((u + .055) / 1.055) ** 2.4).reduce((p, u, i) => p + u * [.2126, .7152, .0722][i], 0) }
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p); return (hi + .05) / (lo + .05)
}
/** Returns {r, label, cls}: AAA >= 7, AA >= 4.5, large-text only >= 3, else fail. */
function grade(a, b) { const r = ratio(a, b); return { r, label: r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'Large only' : 'Low', cls: r >= 4.5 ? 'ok' : r >= 3 ? 'mid' : 'bad' } }
function badge(a, b) { const g = grade(a, b); return `<span class="badge ${g.cls}" title="Contrast ${g.r.toFixed(1)}:1">${g.r.toFixed(1)}:1 ${g.label}</span>` }
const mix = (a, b, t) => { const p = c => [16, 8, 0].map(sh => (parseInt(c.slice(1), 16) >> sh) & 255); const [x, y] = [p(a), p(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') }
const PRESETS = ['#e0709a', '#e8845c', '#e3b04b', '#8fcf8a', '#4fc2b0', '#6fb7d8', '#8f9cf0', '#b08be0']
const swatchRow = (id, cols, cur) => `<div class="sw" role="group" data-for="${id}">${cols.map(c => `<button data-c="${c}" aria-label="${c}" aria-pressed="${c === cur}" style="background:${c}"></button>`).join('')}</div>`

// ---- A5-A8: tabs in a TOP bar. Window grows by D at the top (frame + art move down) and may shrink S at the bottom. ----
// Window art is re-assembled from slices of the shipped base/top PNGs: no new artwork, only the empty strip above the frame is stretched.
const BTN = 34.5 // CHROME_BTN_PX (19) / CHROME_SCALE (0.55), design px
const ICONS = {
  cassette: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="8.5" cy="11.5" r="2"/><circle cx="15.5" cy="11.5" r="2"/><path d="M7 16h10"/></svg>',
  flap: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M5 3.5h9l5 5v12H5z"/><path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h7"/></svg>',
  lyric: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 6h16M4 11h11M4 16h16M4 21h8"/></svg>',
}
const TOPGEO = {
  a5: { D: 60, S: 0, drag: [24, 14, 812, 44], css: '§ .tab{height:38px;top:80px;width:164px;border-radius:9px 9px 0 0;background:#25272c;color:#9c9fa9;box-shadow:inset 0 0 0 1px #3a3d44}§ .t0{left:70px}§ .t1{left:238px}§ .t2{left:406px}§ .tab[aria-pressed=true]{height:48px;top:72px;background:#373a41;color:#e8e8ec;z-index:3;box-shadow:inset 0 0 0 1px #4a4d56}§ .tab[aria-pressed=true]::after{left:12px;right:12px;width:auto;margin:0;top:0;bottom:auto}§ .rule{position:absolute;left:70px;top:118px;width:797px;height:2px;background:#4a4d56;z-index:1}' },
  a6: { D: 0, S: 18, drag: [24, 14, 416, 44], css: '§ .seg{position:absolute;z-index:2;left:452px;top:20.4px;width:372px;height:34.5px;border-radius:9px;background:#25272c;box-shadow:inset 0 2px 5px #0008,0 0 0 1px #3a3d44}§ .tab{top:24.4px;height:26.5px;width:120px;font-size:12.5px;box-shadow:none;background:transparent;color:#9c9fa9}§ .t0{left:456px}§ .t1{left:578px}§ .t2{left:700px}§ .tab[aria-pressed=true]{background:#43464f;color:#e8e8ec;box-shadow:0 1px 3px #0009}§ .tab[aria-pressed=true]::after{bottom:3px}§ .tab:not([aria-pressed=true]):hover{background:#31343a}' },
  a7: { D: 0, S: 18, drag: [472, 14, 364, 44], css: '§ .tab{top:20.4px;height:34.5px;width:126px;font-size:12px;letter-spacing:.06em}§ .t0{left:70px}§ .t1{left:202px}§ .t2{left:334px}§ .tab[aria-pressed=true]::after{bottom:4px;width:24px;margin-left:-12px}' },
  a8: { D: 80, S: 0, drag: [24, 14, 812, 44], css: '§ .tab{top:80px;height:50px;width:255px;display:flex;align-items:center;justify-content:center;gap:10px;background:#2f3238;box-shadow:none;color:#9c9fa9}§ .tab svg{flex:none}§ .t0{left:70px}§ .t1{left:341px}§ .t2{left:612px}§ .tab[aria-pressed=true]{background:#373a41;color:#e8e8ec;box-shadow:0 2px 4px #0006}§ .tab[aria-pressed=true]::after{left:0;right:0;width:auto;margin:0;bottom:-5px;height:3px;border-radius:0}§ .rule{position:absolute;left:70px;top:133px;width:797px;height:1px;background:#4a4d56}' },
}
const slice = (f, sy, sh, dy, dh = sh) => `<div style="position:absolute;left:0;top:${dy}px;width:937px;height:${dh}px;background:url(assets/${f}) 0 ${-sy * dh / sh}px/937px ${937 * dh / sh}px no-repeat"></div>`
function layer(f, D, S) { // zone 1 top, zone 2 stretched side rows, zone 3 frame, zone 4 bottom (S rows of empty margin cut)
  return slice(f, 0, 62, 0) + (D ? slice(f, 56, 5, 62, D) : '') + slice(f, 62, 810, 62 + D) + slice(f, 872 + S, 65 - S, 872 + D)
}
/** v: 'a5'..'a8'. Same states and content as albumWindow. */
function albumTop(v, state, k = 0.4) {
  const g = TOPGEO[v], { D, S } = g, H = 937 + D - S, lyr = state !== 'cover'
  const x = 82.5, y = 84.5 + D, s = 770
  const wantIcon = v === 'a8'
  const tabs = TABS.map((t, i) => `<button class="tab t${i}" ${i === (lyr ? 2 : 0) ? 'aria-pressed="true"' : ''}>${wantIcon ? ICONS[['cassette', 'flap', 'lyric'][i]] : ''}<span>${t}</span></button>`).join('')
  const head = '<div class="lyr-head"><h3>Neon Tape</h3><p>The Dial Tones</p></div>'
  const body = state === 'lyrics'
    ? `${head}<div class="lyr-body"><div class="lyr-lines">${LINES.map((l, i) => `<div class="${i < CUR ? 'past' : i === CUR ? 'cur' : ''}">${l}</div>`).join('')}</div></div><div class="lyr-size"><i>A−</i><i>A+</i></div>`
    : `${head}<div class="lyr-body"><div class="lyr-empty"><b>No lyrics yet</b><span>Paste synced or plain lyrics for this track.</span><i>Add lyrics</i></div></div>`
  const [dx, dy, dw, dh] = g.drag
  const chrome = `<i class="cb" style="left:848px"><u class="m"></u></i><i class="cb" style="left:883.5px"><svg viewBox="0 0 20 20" width="20" height="20"><path d="M4 4l12 12M16 4L4 16" stroke="#767985" stroke-width="1.6" fill="none"/></svg></i>`
  return `<div class="al-wrap" style="--k:${k};height:${H * k}px"><div class="al al-${v}" style="height:${H}px;--accent:#42c3e6"><style>${g.css.replace(/§/g, '.al-' + v)}</style>
    <div style="position:absolute;inset:0;border-radius:10px;background:#2f3138;box-shadow:inset 0 0 0 1px #27282e"></div>${slice('album-base.png', 872 + S, 65 - S, 872 + D)}
    ${lyr ? '' : `<div class="cover" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px"><img src="assets/cover.svg" alt="Cover"></div>`}
    ${lyr ? `<div class="lyr" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px">${body}</div>` : ''}
    ${layer('album-top.png', D, S)}${chrome}
    <div class="drag" style="left:${dx}px;top:${dy}px;width:${dw}px;height:${dh}px"></div>
    ${v === 'a6' ? '<div class="seg"></div>' : ''}${g.css.includes('.rule') ? '<div class="rule"></div>' : ''}${tabs}
  </div></div>`
}
