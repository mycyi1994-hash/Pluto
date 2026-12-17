import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Gno, snapshot, networks } from '../src/sdk'
import { cachedDepth, clearDepth, recentDepth, depthScale } from '../src/depthData'

const m = snapshot('Onyx', 1000)
const ticks = [12600, 13320, 13620, 13980, 14220]
const results = [
  '(1000 int64)',
  ticks.map((t) => '(' + t + ' int32)').join(','),
  '(23 int64)',
  '(-12 int64)',
  '(7 int64)',
  '(50 int64)',
  '(-23 int64)',
]
function response(value: string) {
  return { result: { response: { ResponseBase: { Data: btoa(value) } } } }
}
test('depth uses two read-only batches, matches shuffled ids, and includes exact spot', async (t) => {
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, networks.Onyx.rpc + '/')
    assert.equal(init.method, 'POST')
    const queries = JSON.parse(String(init.body))
    for (const q of queries) {
      assert.equal(q.method, 'abci_query')
      assert.equal(q.params.path, 'vm/qeval')
      assert.match(atob(q.params.data), /^gno\.land\/r\/gnoswap\/pool\.Get/)
    }
    assert.equal(queries.length, count === 0 ? 2 : ticks.length)
    const output = queries.map((q: { id: string }) => ({ id: q.id, ...response(results[count++]) }))
    return Response.json(output.reverse())
  })
  const depth = await new Gno('Onyx').depth(m)
  assert.equal(count, 7)
  assert.equal(depth.length, 55)
  assert.equal(depth.find((d) => d.tick === m.tick)?.liquidity, 1000n)
  assert.equal(depth[0].liquidity, 989n)
  assert.equal(depth.at(-1)?.liquidity, 1034n)
})
test('GET-only gateways can load depth when batch is unsupported', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    if (init.method === 'POST') return Response.json({}, { status: 405 })
    return Response.json(response(results[calls++]))
  })
  const depth = await new Gno('Onyx').depth(m)
  assert.equal(calls, 7)
  assert.equal(depth.at(-1)?.liquidity, 1034n)
})
test('depth cache shares pending reads, expires, isolates networks and ranges, and retries failures', async (t) => {
  clearDepth()
  t.mock.timers.enable({ apis: ['Date'], now: 1 })
  let calls = 0
  t.mock.method(Gno.prototype, 'depth', async () => {
    if (++calls === 2) throw new Error('offline')
    return [{ tick: m.tick, liquidity: 1n }]
  })
  const entry = cachedDepth('Onyx', m)
  assert.equal(entry, cachedDepth('Onyx', m))
  assert.equal(recentDepth('Onyx', m), undefined)
  assert.equal(await entry.promise, recentDepth('Onyx', m))
  assert.equal(recentDepth('Onyx', { ...m, lower: m.lower - 60 }), undefined)
  assert.equal(recentDepth('Mainnet', m), undefined)
  await assert.rejects(cachedDepth('Mainnet', m).promise, /offline/)
  await cachedDepth('Mainnet', m).promise
  assert.equal(calls, 3)
  t.mock.timers.tick(30000)
  assert.equal(recentDepth('Onyx', m), undefined)
  await cachedDepth('Onyx', m).promise
  assert.equal(calls, 4)
  clearDepth()
  assert.equal(recentDepth('Onyx', m), undefined)
})

test('depth log scale keeps zero, covers spikes and can switch back to linear', () => {
  const rows = [0n, 10n ** 13n, 10n ** 14n, 10n ** 16n].map((liquidity) => ({ liquidity }))
  const scale = depthScale(rows)
  assert.equal(scale.log, true)
  assert.deepEqual(scale.axis, [12, 13, 14, 15, 16])
  assert.deepEqual(scale.heights, [0, 25, 50, 100])
  assert.deepEqual(depthScale(rows, false).heights, [0, 0.1, 1, 100])
  assert.equal(depthScale([{ liquidity: 10n }, { liquidity: 20n }]).log, false)
  assert.deepEqual(depthScale([{ liquidity: 0n }], true).heights, [0])
})
