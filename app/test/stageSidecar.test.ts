import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importsVcRuntime } from '../../scripts/stage-sidecar.mjs'

test('importsVcRuntime flags an exe that needs the VC++ Redistributable', () => {
  assert.equal(importsVcRuntime(Buffer.from('\0KERNEL32.dll\0VCRUNTIME140.dll\0')), true)
  assert.equal(importsVcRuntime(Buffer.from('\0msvcp140.dll\0')), true)
})

test('importsVcRuntime passes a statically linked exe', () => {
  assert.equal(importsVcRuntime(Buffer.from('\0KERNEL32.dll\0ole32.dll\0mmdevapi.dll\0')), false)
})
