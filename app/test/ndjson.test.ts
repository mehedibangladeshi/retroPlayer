import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isAbsolute } from 'node:path'
import { isValidCommand, LineSplitter, parseEvent, receiveEventLine } from '../src/main/ndjson.ts'
import { MAX_LOAD_PATHS } from '../src/shared/protocol.ts'

const v = 1

test('a rejected event handler is logged and later stdout lines still arrive', t => {
  t.mock.method(console, 'error', () => {})
  const received: string[] = []
  for (const line of ['{"v":1,"type":"ended"}', '{"v":1,"type":"position","positionMs":5}']) {
    assert.doesNotThrow(() => receiveEventLine(line, event => {
      if (event.type === 'ended') throw Error('malformed downstream data')
      received.push(event.type)
    }))
  }
  assert.deepEqual(received, ['position'])
})

test('pathsInfo parses metadata and skipped paths; scanPaths validates its bounded input', () => {
  const event = { v, type: 'pathsInfo', paths: ['/a.wav', '/gone.wav'], tracks: [{ path: '/a.wav', title: 'A', artist: 'Artist', trackNo: 2, durationMs: 250 }], skipped: ['/gone.wav'] }
  assert.deepEqual(parseEvent(JSON.stringify(event)), event)
  assert.deepEqual(parseEvent(JSON.stringify({ v, type: 'pathsInfo', paths: [], tracks: [] })), { v, type: 'pathsInfo', paths: [], tracks: [] })
  for (const paths of [[], ['/a.wav', '/a.wav', '/missing'], Array(MAX_LOAD_PATHS).fill('/a.wav')]) {
    assert.equal(isValidCommand({ v, type: 'scanPaths', paths }), true)
  }
  for (const paths of [undefined, '/a.wav', [3], [''], Array(MAX_LOAD_PATHS + 1).fill('/a.wav')]) {
    assert.equal(isValidCommand({ v, type: 'scanPaths', paths }), false)
  }
  for (const keepPlaying of [true, false]) assert.equal(isValidCommand({ v, type: 'loadPaths', paths: ['/a.wav'], keepPlaying }), true)
  for (const keepPlaying of ['yes', 1, null]) assert.equal(isValidCommand({ v, type: 'loadPaths', paths: ['/a.wav'], keepPlaying }), false)
})

test('isValidCommand accepts every renderer command', () => {
  for (const c of [
    { v, type: 'load', path: '/music/a.flac' },
    { v, type: 'play' },
    { v, type: 'pause' },
    { v, type: 'stop' },
    { v, type: 'unload' },
    { v, type: 'seek', positionMs: 1000 },
    { v, type: 'seekRelative', deltaMs: -10000 },
    { v, type: 'playSound', name: 'click' },
    { v, type: 'playSound', name: 'stop' },
    { v, type: 'playSound', name: 'seek' },
    { v, type: 'playSound', name: 'motor', loop: true },
    { v, type: 'playSound', name: 'motor', loop: false },
    { v, type: 'stopSound', name: 'motor' }
  ]) {
    assert.equal(isValidCommand(c), true, JSON.stringify(c))
  }
})

test('isValidCommand accepts every supported extension in any case', () => {
  for (const ext of ['flac', 'wav', 'mp3', 'm4a', 'aac', 'ogg', 'oga', 'FLAC', 'Mp3']) {
    assert.equal(isValidCommand({ v, type: 'load', path: `/x/song.${ext}` }), true, ext)
  }
})

test('isValidCommand rejects loadSound from the renderer', () => {
  assert.equal(isValidCommand({ v, type: 'loadSound', name: 'click', path: '/x/a.mp3' }), false)
})

test('isValidCommand rejects unknown types, wrong version and non-objects', () => {
  assert.equal(isValidCommand({ v, type: 'explode' }), false)
  assert.equal(isValidCommand({ v: 2, type: 'play' }), false)
  assert.equal(isValidCommand({ type: 'play' }), false)
  assert.equal(isValidCommand(null), false)
  assert.equal(isValidCommand('play'), false)
})

test('isValidCommand rejects bad load paths', () => {
  for (const path of ['', '/x/notes.txt', '/x/noext', '/x/song.', 'flac', 42, null]) {
    assert.equal(isValidCommand({ v, type: 'load', path }), false, String(path))
  }
})

test('file and folder commands require host-absolute paths', () => {
  for (const type of ['load', 'loadAlbum', 'scanAlbum']) {
    for (const path of ['', 'song.flac', './song.flac', '../album', 'album/song.mp3']) {
      assert.equal(isValidCommand({ v, type, path }), false, `${type}: ${path}`)
    }
    const path = 'C:\\Music\\B.MP3'
    assert.equal(isValidCommand({ v, type, path }), isAbsolute(path))
  }
})

test('isValidCommand rejects bad seek values and sound names', () => {
  assert.equal(isValidCommand({ v, type: 'seek', positionMs: Infinity }), false)
  assert.equal(isValidCommand({ v, type: 'seekRelative', deltaMs: '5' }), false)
  assert.equal(isValidCommand({ v, type: 'playSound', name: 'boom' }), false)
  assert.equal(isValidCommand({ v, type: 'playSound', name: 'toString' }), false)
  assert.equal(isValidCommand({ v, type: 'playSound', name: 1 }), false)
  assert.equal(isValidCommand({ v, type: 'playSound', name: 'motor', loop: 'yes' }), false)
  assert.equal(isValidCommand({ v, type: 'stopSound', name: 'boom' }), false)
  assert.equal(isValidCommand({ v, type: 'stopSound' }), false)
})

test('parseEvent parses valid events', () => {
  assert.deepEqual(parseEvent('{"v":1,"type":"position","positionMs":5}'), { v, type: 'position', positionMs: 5 })
  assert.deepEqual(parseEvent('{"v":1,"type":"ended"}'), { v, type: 'ended' })
})

test('parseEvent drops invalid lines', (t) => {
  t.mock.method(console, 'error', () => {})
  assert.equal(parseEvent('not json'), null)
  assert.equal(parseEvent('{"v":2,"type":"ended"}'), null)
  assert.equal(parseEvent('{"v":1,"type":"mystery"}'), null)
  assert.equal(parseEvent('[1,2]'), null)
  assert.equal(parseEvent('null'), null)
})

test('LineSplitter splits across chunk boundaries and ignores empty lines', () => {
  const s = new LineSplitter()
  assert.deepEqual(s.push('{"a":'), [])
  assert.deepEqual(s.push('1}\n{"b":2}\n\n{"c"'), ['{"a":1}', '{"b":2}'])
  assert.deepEqual(s.push(':3}\r\n'), ['{"c":3}'])
  assert.deepEqual(s.push(''), [])
})

test('LineSplitter drops lines over 16 MiB, including fragmented lines, and recovers at the next newline', () => {
  const s = new LineSplitter()
  const cap = 16 * 1024 * 1024
  assert.deepEqual(s.push('a'.repeat(cap)), [])
  assert.deepEqual(s.push('b'), [])
  assert.deepEqual(s.push('discard this remainder'), [])
  assert.deepEqual(s.push('\nok\n'), ['ok'])
  assert.deepEqual(s.push('x'.repeat(cap + 1) + '\ngood\n'), ['good'])
  assert.deepEqual(s.push('é'.repeat(cap / 2 + 1) + '\nafter unicode\n'), ['after unicode'])
  assert.deepEqual(s.push('z'.repeat(cap) + '\n').map(line => line.length), [cap])
})

test('loadAlbum needs a non-empty string path', () => {
  assert.equal(isValidCommand({ v, type: 'loadAlbum', path: '/music/album' }), true)
  assert.equal(isValidCommand({ v, type: 'loadAlbum', path: '' }), false)
  assert.equal(isValidCommand({ v, type: 'loadAlbum', path: 3 }), false)
})

test('loadPaths needs 1 to MAX_LOAD_PATHS non-empty string paths and optional index and play', () => {
  for (const c of [
    { v, type: 'loadPaths', paths: ['/m/a.flac'] },
    { v, type: 'loadPaths', paths: ['/m/a.flac', '/m/a.flac', '/m/notes.txt'], index: 2, play: false }
  ]) assert.equal(isValidCommand(c), true, JSON.stringify(c))
  for (const c of [
    { v, type: 'loadPaths' },
    { v, type: 'loadPaths', paths: [] },
    { v, type: 'loadPaths', paths: '/m/a.flac' },
    { v, type: 'loadPaths', paths: ['/m/a.flac', 3] },
    { v, type: 'loadPaths', paths: [''] },
    { v, type: 'loadPaths', paths: ['/m/a.flac'], index: -1 },
    { v, type: 'loadPaths', paths: ['/m/a.flac'], index: 1.5 },
    { v, type: 'loadPaths', paths: ['/m/a.flac'], play: 'yes' },
    { v, type: 'loadPaths', paths: Array(MAX_LOAD_PATHS + 1).fill('/m/a.flac') }
  ]) assert.equal(isValidCommand(c), false, JSON.stringify(c).slice(0, 120))
  assert.equal(isValidCommand({ v, type: 'loadPaths', paths: Array(MAX_LOAD_PATHS).fill('/m/a.flac') }), true)
})

test('playIndex needs a non-negative integer', () => {
  for (const index of [0, 3]) assert.equal(isValidCommand({ v, type: 'playIndex', index }), true)
  for (const index of [-1, 1.5, '2', NaN]) assert.equal(isValidCommand({ v, type: 'playIndex', index }), false)
})

test('track indexes and seeks reject unsafe and excessive integers', () => {
  for (const index of [Number.MAX_SAFE_INTEGER, 2 ** 53, 1_000_000, Infinity]) {
    assert.equal(isValidCommand({ v, type: 'playIndex', index }), false)
    assert.equal(isValidCommand({ v, type: 'loadAlbum', path: '/music', index }), false)
  }
  for (const value of [2 ** 53, 1.5, 86_400_001, -86_400_001]) {
    assert.equal(isValidCommand({ v, type: 'seek', positionMs: value }), false)
    assert.equal(isValidCommand({ v, type: 'seekRelative', deltaMs: value }), false)
  }
  assert.equal(isValidCommand({ v, type: 'loadAlbum', path: '/music', index: 0 }), true)
  assert.equal(isValidCommand({ v, type: 'seek', positionMs: -1 }), false)
  assert.equal(isValidCommand({ v, type: 'seek', positionMs: 86_400_000 }), true)
  assert.equal(isValidCommand({ v, type: 'seekRelative', deltaMs: -10000 }), true)
})

test('parseEvent accepts playlist events', () => {
  assert.equal(parseEvent(JSON.stringify({ v, type: 'playlist', album: null }))?.type, 'playlist')
  assert.equal(parseEvent(JSON.stringify({ v, type: 'playlist', album: { tracks: [] } }))?.type, 'playlist')
})

test('isValidCommand accepts setVolume, setLoop, setShuffle, next and previous', () => {
  for (const c of [
    { v, type: 'setVolume', volume: 0 },
    { v, type: 'setVolume', volume: 0.5 },
    { v, type: 'setLoop', on: true },
    { v, type: 'setLoop', on: false },
    { v, type: 'setShuffle', on: true },
    { v, type: 'setShuffle', on: false },
    { v, type: 'next' },
    { v, type: 'previous' }
  ]) {
    assert.equal(isValidCommand(c), true, JSON.stringify(c))
  }
})

test('isValidCommand accepts setBoost with a finite number only', () => {
  assert.equal(isValidCommand({ v, type: 'setBoost', boostDb: 6 }), true)
  for (const boostDb of [NaN, Infinity, '6', null]) assert.equal(isValidCommand({ v, type: 'setBoost', boostDb }), false, String(boostDb))
  assert.equal(isValidCommand({ v, type: 'setBoost' }), false)
})

test('isValidCommand rejects bad setVolume values', () => {
  for (const volume of [NaN, Infinity, '0.5', null]) {
    assert.equal(isValidCommand({ v, type: 'setVolume', volume }), false, String(volume))
  }
  assert.equal(isValidCommand({ v, type: 'setVolume' }), false)
})

test('isValidCommand accepts setSoundVolume with a finite number only', () => {
  for (const volume of [0, 0.5, 1, -1, 2]) {
    assert.equal(isValidCommand({ v, type: 'setSoundVolume', volume }), true, String(volume))
  }
  for (const volume of [NaN, Infinity, '0.5', null, undefined]) {
    assert.equal(isValidCommand({ v, type: 'setSoundVolume', volume }), false, String(volume))
  }
})

test('isValidCommand rejects non-boolean setLoop and setShuffle values', () => {
  for (const type of ['setLoop', 'setShuffle']) {
    for (const on of [1, 'yes', null]) {
      assert.equal(isValidCommand({ v, type, on }), false, `${type} ${String(on)}`)
    }
    assert.equal(isValidCommand({ v, type }), false, `${type} missing on`)
  }
})

test('parseEvent accepts options and levels events', () => {
  const options = { v, type: 'options', volume: 0.8, loop: true, shuffle: false }
  assert.deepEqual(parseEvent(JSON.stringify(options)), options)
  const levels = { v, type: 'levels', rms: 0.1, peak: 0.4, bands: new Array(16).fill(0.2), wave: new Array(64).fill(0.3) }
  assert.deepEqual(parseEvent(JSON.stringify(levels)), levels)
})

test('parseEvent accepts artwork events', () => {
  assert.deepEqual(parseEvent('{"v":1,"type":"artwork","cover":null}'), { v, type: 'artwork', cover: null })
  assert.deepEqual(parseEvent('{"v":1,"type":"artwork","cover":"data:image/png;base64,AAAA"}'), { v, type: 'artwork', cover: 'data:image/png;base64,AAAA' })
})

test('scanAlbum needs a string path', () => {
  assert.equal(isValidCommand({ v, type: 'scanAlbum', path: '/music/album' }), true)
  assert.equal(isValidCommand({ v, type: 'scanAlbum' }), false)
  assert.equal(isValidCommand({ v, type: 'scanAlbum', path: 3 }), false)
})
