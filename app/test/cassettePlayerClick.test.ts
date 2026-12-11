import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cassetteClick, cassetteMenu } from '../src/shared/api.ts'

test('cassette menu lists the four entries in order', () => {
  assert.deepEqual(cassetteMenu(true).map(i => [i.id, i.label, i.enabled]), [
    ['face', 'Change Cassette face…', true],
    ['edit', 'Edit Album…', true],
    ['album', 'Import album', true],
    ['file', 'Import single', true]
  ])
})

test('cassette menu disables only the edit entries when the playing album is not on the rack', () => {
  assert.deepEqual(cassetteMenu(false).map(i => i.enabled), [false, false, true, true])
})

test('cassette click opens the menu with the edit permission', async () => {
  const seen: boolean[] = []
  await cassetteClick(async () => true, canEdit => { seen.push(canEdit) })
  await cassetteClick(async () => false, canEdit => { seen.push(canEdit) })
  assert.deepEqual(seen, [true, false])
})

test('cassette click still opens the menu when the permission check rejects', async () => {
  const seen: boolean[] = []
  await cassetteClick(async (): Promise<boolean> => { throw Error('IPC unavailable') }, canEdit => { seen.push(canEdit) })
  assert.deepEqual(seen, [false])
})

test('cassette click waits for the permission before opening the menu', async () => {
  let finish!: (value: boolean) => void
  let opened = false
  const pending = cassetteClick(() => new Promise<boolean>(resolve => { finish = resolve }), () => { opened = true })
  assert.equal(opened, false)
  finish(true)
  await pending
  assert.equal(opened, true)
})
