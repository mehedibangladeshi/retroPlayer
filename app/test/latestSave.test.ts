import { test } from 'node:test'
import assert from 'node:assert/strict'
import { latestSave } from '../src/renderer/src/latestSave.ts'

test('colour dragging serializes saves and retains the final value while a save is in flight', async () => {
  const saved: (string | null)[] = []
  let release!: () => void
  const save = latestSave<string | null>(async colour => {
    saved.push(colour)
    if (saved.length === 1) await new Promise<void>(resolve => { release = resolve })
  })
  const done = save('#111111')
  void save('#222222')
  void save('#abcdef')
  assert.deepEqual(saved, ['#111111'])
  release()
  await done
  assert.deepEqual(saved, ['#111111', '#abcdef'])
  await save(null)
  assert.deepEqual(saved, ['#111111', '#abcdef', null])
})
