import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contextMenu, parseHidden, parseLocked, setHidden } from '../src/main/contextMenu.ts'

const windows = [
  { label: 'Playlist', visible: true },
  { label: 'Album', visible: false }
]

const acts = { reset: () => {}, fillGaps: () => {} }
const boost = { db: 0, set: () => {} }

test('contextMenu: Windows comes first and lists every window as a checkbox ticked by its visibility', () => {
  const [first] = contextMenu(windows, () => {}, acts, boost)
  assert.equal(first.label, 'Windows')
  const sub = (first.submenu as { label: string; type: string; checked: boolean }[]).filter((i) => i.type === 'checkbox' && i.label !== 'Lock Windows')
  assert.deepEqual(sub.map(({ label, type, checked }) => ({ label, type, checked })), [
    { label: 'Playlist', type: 'checkbox', checked: true },
    { label: 'Album', type: 'checkbox', checked: false }
  ])
})

test('contextMenu: clicking a window asks to flip its visibility', () => {
  const calls: [number, boolean][] = []
  const sub = contextMenu(windows, (i, show) => calls.push([i, show]), acts, boost)[0].submenu as { click: () => void }[]
  sub[0].click()
  sub[1].click()
  assert.deepEqual(calls, [[0, false], [1, true]])
})

test('contextMenu: the Windows submenu ends with a separator, Reset Windows and Fill Gaps that run their actions', () => {
  const calls: string[] = []
  const sub = contextMenu(windows, () => {}, { reset: () => calls.push('reset'), fillGaps: () => calls.push('fill') }, boost)[0].submenu as { label?: string; type?: string; click?: () => void }[]
  const tail = sub.slice(windows.length)
  assert.deepEqual(tail.map((i) => i.label ?? i.type), ['separator', 'Reset Windows', 'Fill Gaps', 'Lock Windows'])
  tail[1].click!()
  tail[2].click!()
  assert.deepEqual(calls, ['reset', 'fill'])
})

test('contextMenu: album and cassette editing precede Settings, Check for Updates, About and Donate', () => {
  const labels = contextMenu(windows, () => {}, acts, boost).filter((i) => i.type !== 'separator').map((i) => i.label)
  assert.deepEqual(labels, ['Windows', 'Volume boost', 'Keyboard Shortcuts', 'Open file…', 'Open album…', 'Edit Album…', 'Change cassette face…', 'Reset player', 'Settings…', 'Check for Updates…', 'About', 'Donate (bKash)…'])
})

test('contextMenu: Open file and Open album run their supplied import actions', () => {
  const calls: string[] = []
  const menu = contextMenu(windows, () => {}, { ...acts, openFile: () => calls.push('file'), openAlbum: () => calls.push('album') }, boost)
  for (const label of ['Open file…', 'Open album…']) {
    const item = menu.find((i) => i.label === label)!
    assert.equal(item.enabled, true)
    ;(item.click as () => void)()
  }
  assert.deepEqual(calls, ['file', 'album'])
  const unwired = contextMenu(windows, () => {}, acts, boost)
  for (const label of ['Open file…', 'Open album…']) assert.equal(unwired.find((i) => i.label === label)?.enabled, false)
})

test('contextMenu: Change cassette face… shares Edit Album enablement and calls its own action', () => {
  let changed = 0
  const editCassetteFace = () => changed++
  for (const editAlbum of [undefined, () => {}]) {
    const menu = contextMenu(windows, () => {}, { ...acts, editAlbum, editCassetteFace }, boost)
    const edit = menu.findIndex((i) => i.label === 'Edit Album…')
    const face = menu[edit + 1]
    assert.equal(face.label, 'Change cassette face…')
    assert.equal(face.enabled, !!editAlbum)
    assert.equal(face.enabled, menu[edit].enabled)
    if (face.enabled) (face.click as () => void)()
  }
  assert.equal(changed, 1)
})

test('contextMenu: Keyboard Shortcuts lists every app shortcut with its key, shown only (never bound)', () => {
  const sub = contextMenu(windows, () => {}, acts, boost)[2].submenu as { label?: string; accelerator?: string; registerAccelerator?: boolean; type?: string }[]
  const rows = sub.filter((i) => i.type !== 'separator')
  for (const r of rows) assert.equal(r.registerAccelerator, false, r.label)
  const keys = rows.map((r) => r.accelerator)
  for (const k of ['Space', 'Left', 'Right', 'N', 'P', 'Up', 'Down', 'L', 'S', 'V', 'CmdOrCtrl+O', 'CmdOrCtrl+Shift+O', 'CmdOrCtrl+L', 'Enter']) {
    assert.ok(keys.includes(k), `missing ${k}`)
  }
  assert.equal(rows.find((r) => r.accelerator === 'Space')?.label, 'Play / Pause')
})

test('contextMenu: Volume boost is a radio list of the steps, the current one checked, click sets it', () => {
  const calls: number[] = []
  const item = contextMenu(windows, () => {}, acts, { db: 6, set: (d) => calls.push(d) })[1]
  assert.equal(item.label, 'Volume boost')
  const sub = item.submenu as { label: string; type: string; checked: boolean; click: () => void }[]
  assert.deepEqual(sub.map((i) => [i.label, i.type, i.checked]), [
    ['Off', 'radio', false], ['+3 dB', 'radio', false], ['+6 dB', 'radio', true], ['+9 dB', 'radio', false], ['+12 dB', 'radio', false]
  ])
  sub[4].click()
  assert.deepEqual(calls, [12])
})

test('setHidden: hiding adds the window once, showing removes it', () => {
  assert.deepEqual(setHidden(undefined, 'album', true), ['album'])
  assert.deepEqual(setHidden(['album'], 'album', true), ['album'])
  assert.deepEqual(setHidden(['album', 'rack'], 'album', false), ['rack'])
  assert.deepEqual(setHidden(undefined, 'album', false), [])
})

test('parseHidden: keeps only window ids from a hand-edited or corrupt file', () => {
  assert.deepEqual(parseHidden(['album', 3, '', 'rack', null]), ['album', 'rack'])
  assert.equal(parseHidden('album'), undefined)
  assert.equal(parseHidden(undefined), undefined)
})

test('parseLocked: only a boolean survives', () => {
  assert.equal(parseLocked(true), true)
  assert.equal(parseLocked(false), false)
  assert.equal(parseLocked('yes'), undefined)
  assert.equal(parseLocked(1), undefined)
  assert.equal(parseLocked(undefined), undefined)
})

test('contextMenu: Lock Windows is a checkbox ticked by locked, enabled when locked or lockable, and runs toggleLock', () => {
  const find = (locked: boolean, canLock: boolean, toggleLock = () => {}) =>
    (contextMenu(windows, () => {}, { ...acts, toggleLock }, boost, locked, canLock)[0].submenu as { label?: string; type?: string; checked?: boolean; enabled?: boolean; click?: () => void }[]).find((i) => i.label === 'Lock Windows')!
  assert.equal(find(false, true).type, 'checkbox')
  assert.deepEqual([find(false, true).checked, find(false, true).enabled], [false, true])
  assert.deepEqual([find(false, false).checked, find(false, false).enabled], [false, false])
  assert.deepEqual([find(true, false).checked, find(true, false).enabled], [true, true])
  let n = 0
  find(false, true, () => n++).click!()
  assert.equal(n, 1)
})

test('contextMenu: Reset player follows the edit items behind a separator and calls its action', () => {
  const calls: string[] = []
  const menu = contextMenu(windows, () => {}, { ...acts, resetPlayer: () => calls.push('reset') }, boost)
  const i = menu.findIndex((m) => m.label === 'Reset player')
  assert.equal(menu[i - 1].type, 'separator')
  assert.equal(menu[i - 2].label, 'Change cassette face…')
  assert.equal(menu[i].enabled, true)
  ;(menu[i].click as () => void)()
  assert.deepEqual(calls, ['reset'])
  assert.equal(contextMenu(windows, () => {}, acts, boost).find((m) => m.label === 'Reset player')?.enabled, false)
})

test('contextMenu: Settings, About and Donate run their callbacks; Check for Updates stays a stub', () => {
  const calls: string[] = []
  const menu = contextMenu(windows, () => {}, { ...acts, settings: () => calls.push('settings'), about: () => calls.push('about'), donate: () => calls.push('donate') }, boost)
  for (const label of ['Settings…', 'About', 'Donate (bKash)…']) (menu.find((m) => m.label === label)!.click as () => void)()
  assert.deepEqual(calls, ['settings', 'about', 'donate'])
  assert.equal(menu.find((m) => m.label === 'Check for Updates…')!.click, undefined)
})
