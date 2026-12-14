import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseRack } from '../src/main/rack.ts'
import { saveLyricsTheme } from '../src/main/lyricsTheme.ts'
import { DEFAULT_LYRICS_THEME, LYRICS_THEME_PRESETS, activeLyricsDraft, lyricsErrorColour, lyricsReadability, lyricsThemeVars, parseLyricsTheme } from '../src/shared/lyricsTheme.ts'
import { contrastRatio, isReadable } from '../src/shared/flapTheme.ts'
import type { FlapState } from '../src/shared/jFlap.ts'

const theme = { bg: '#0f1014', h: '#f1f1f4', sub: '#8c8f99', cur: '#ffffff', up: '#9a9da8', past: '#474a54' }
const entry = { dir: '/a', text: 'A', image: null, bg: '#123456', ink: '#ffffff', lastUsed: 1 }
const state: FlapState = { dir: '/a', revision: 2, open: false, eligible: true, reveal: false, draft: null, message: null, pages: [] }

test('a lyrics theme needs all six roles as #rrggbb and ignores extras', () => {
  assert.deepEqual(parseLyricsTheme({ ...theme, bg: '#0F1014', extra: 1 }), theme)
  for (const role of Object.keys(theme)) {
    for (const bad of ['red', '#fff', '#12345678', '#123456\n', 'var(--x)', '', 7, null, undefined]) assert.equal(parseLyricsTheme({ ...theme, [role]: bad }), undefined)
  }
  for (const value of [null, [], 'Slate', { bg: theme.bg }]) assert.equal(parseLyricsTheme(value), undefined)
})

test('presets are valid, the default is today\'s Slate, and current and upcoming lines pass AA', () => {
  assert.equal(LYRICS_THEME_PRESETS.length, 6)
  assert.deepEqual(DEFAULT_LYRICS_THEME, { bg: '#212329', h: '#e8e8ec', sub: '#8c8f99', cur: '#e8e8ec', up: '#8a8d98', past: '#51545e' })
  for (const { name, ...t } of LYRICS_THEME_PRESETS) {
    assert.deepEqual(parseLyricsTheme(t), t, name)
    const [cur, up] = lyricsReadability(t)
    assert.ok(isReadable(cur.ratio) && isReadable(up.ratio), name)
  }
})

test('readability lists current, upcoming and past against the background', () => {
  const rows = lyricsReadability({ ...theme, bg: '#000000', cur: '#ffffff', up: '#000000', past: '#777777' })
  assert.deepEqual(rows.map(r => r.role), ['cur', 'up', 'past'])
  assert.equal(rows[0].ratio, 21)
  assert.equal(rows[0].grade, 'AAA')
  assert.equal(rows[1].grade, 'Low')
})

test('css variables are fixed names with validated hex values and a derived rule', () => {
  const vars = lyricsThemeVars(theme)
  assert.deepEqual(Object.keys(vars), ['--ly-bg', '--ly-h', '--ly-sub', '--ly-cur', '--ly-up', '--ly-past', '--ly-rule', '--ly-error'])
  assert.equal(vars['--ly-bg'], theme.bg)
  assert.match(vars['--ly-rule'], /^#[0-9a-f]{6}$/)
  assert.equal(lyricsThemeVars(DEFAULT_LYRICS_THEME)['--ly-rule'], '#33353b')
  assert.deepEqual(lyricsThemeVars(undefined), {})
})

test('rack load keeps a valid lyrics theme, drops a malformed one and keeps other overrides', () => {
  const saved = parseRack({ entries: [{ ...entry, custom: { accent: '#112233', lyricsTheme: { ...theme, bg: '#0F1014' } } }] })
  assert.deepEqual(saved.entries[0].custom, { accent: '#112233', lyricsTheme: theme })
  const bad = parseRack({ entries: [{ ...entry, custom: { accent: '#112233', lyricsTheme: { ...theme, up: 'blue' } } }] })
  assert.deepEqual(bad.entries[0].custom, { accent: '#112233' })
})

test('saving and resetting a lyrics theme affects only the current, authorised album and needs no open J-Flap', () => {
  const original = { accent: '#112233', flapTheme: { bg: '#f3ecdc', text: '#2b2118' } }
  const rack = parseRack({ entries: [{ ...entry, custom: original }, { ...entry, dir: '/b' }] })
  const request = { dir: state.dir, revision: state.revision, theme }
  const saved = saveLyricsTheme(rack, state, true, request)
  assert.deepEqual(saved.entries[0].custom, { ...original, lyricsTheme: theme })
  assert.equal(saved.entries[1], rack.entries[1])
  assert.deepEqual(saveLyricsTheme(saved, state, true, { ...request, theme: null }), rack)
  assert.throws(() => saveLyricsTheme(rack, state, false, request))
  assert.throws(() => saveLyricsTheme(rack, { ...state, eligible: false }, true, request))
  assert.throws(() => saveLyricsTheme(rack, state, true, { ...request, revision: 1 }))
  assert.throws(() => saveLyricsTheme(rack, state, true, { ...request, dir: '/b' }))
  assert.throws(() => saveLyricsTheme({ ...rack, entries: [] }, state, true, request))
  assert.throws(() => saveLyricsTheme(rack, state, true, { ...request, theme: { ...theme, bg: 'black' } }))
  assert.throws(() => saveLyricsTheme(rack, state, true, { ...request, theme: undefined }))
})

test('the save is wired through IPC, preload and main with the album window as the only sender', async () => {
  const { readFileSync } = await import('node:fs')
  const src = (rel: string): string => readFileSync(new URL(`../src/${rel}`, import.meta.url), 'utf8')
  assert.match(src('shared/api.ts'), /saveLyricsTheme\(save: LyricsThemeSave\): Promise<void>/)
  assert.match(src('preload/index.ts'), /saveLyricsTheme: \(save\) => ipcRenderer\.invoke\(IPC\.lyricsSaveTheme, save\)/)
  assert.match(src('main/index.ts'), /saveLyricsTheme\(rackFile, flap\.state\(\), isFrom\(album\.win, e\), arg\)/)
})

test('every preset keeps past lines at 3:1 (they are clickable), current and upcoming at AA, and the header readable', () => {
  for (const { name, ...t } of LYRICS_THEME_PRESETS) {
    const ratio = (text: string): number => contrastRatio({ bg: t.bg, text })
    assert.ok(ratio(t.past) >= 3, name + ' past')
    assert.ok(ratio(t.cur) >= 4.5 && ratio(t.up) >= 4.5 && ratio(t.h) >= 4.5 && ratio(t.sub) >= 4.5, name)
    assert.ok(t.past !== t.up, name)
  }
})

test('the error colour reaches AA on every preset background and the default', () => {
  for (const bg of [...LYRICS_THEME_PRESETS.map(p => p.bg), DEFAULT_LYRICS_THEME.bg, '#808080', '#ffffff', '#000000']) {
    const c = lyricsErrorColour(bg)
    assert.match(c, /^#[0-9a-f]{6}$/)
    if (bg !== '#808080') assert.ok(contrastRatio({ bg, text: c }) >= 4.5, bg)
  }
  assert.equal(lyricsThemeVars(theme)['--ly-error'], lyricsErrorColour(theme.bg))
})

test('an optimistic draft applies only to the album and revision it was made for', () => {
  const draft = { dir: '/a', revision: 2, theme }
  assert.equal(activeLyricsDraft(draft, '/a', 2), draft)
  assert.equal(activeLyricsDraft(draft, '/b', 2), undefined)
  assert.equal(activeLyricsDraft(draft, '/a', 3), undefined)
  assert.equal(activeLyricsDraft(undefined, '/a', 2), undefined)
  assert.equal(activeLyricsDraft({ ...draft, theme: null }, '/a', 2)?.theme, null)
})
