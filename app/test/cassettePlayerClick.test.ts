import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cassetteClick } from '../src/shared/api.ts'

test('cassette click leaves the Open menu alone when editing succeeds', async () => {
  await cassetteClick(async () => true, () => assert.fail('menu must stay unchanged'))
})

test('cassette click falls back to the Open menu on false or rejection', async () => {
  for (const edit of [async () => false, async (): Promise<boolean> => { throw Error('IPC unavailable') }]) {
    let opened = 0
    await cassetteClick(edit, () => { opened++ })
    assert.equal(opened, 1)
  }
})

test('cassette click waits for the edit result before opening the menu', async () => {
  let finish!: (value: boolean) => void
  let opened = false
  const pending = cassetteClick(() => new Promise<boolean>(resolve => { finish = resolve }), () => { opened = true })
  assert.equal(opened, false)
  finish(false)
  await pending
  assert.equal(opened, true)
})
