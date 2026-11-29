// Wait for repeated readings to agree so delayed window movement does not make E2E checks flaky.
// Optional readiness rejects intermediate animation plateaus without relaxing exact geometry checks.
export async function waitStable(read, {
  stableMs = 300,
  deadlineMs = 5000,
  intervalMs = 100,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = Date.now,
  ready = () => true,
  equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)
} = {}) {
  let a = await read()
  let latest = a
  const start = now()
  let since = now()

  while (now() - start < deadlineMs) {
    await sleep(intervalMs)
    const b = await read()
    latest = b
    if (equal(a, b) && ready(b)) {
      if (now() - since >= stableMs) return b
    } else {
      a = b
      since = now()
    }
  }

  if (!ready(latest)) throw new Error('Window geometry did not settle: ' + JSON.stringify(latest))
  return latest
}
