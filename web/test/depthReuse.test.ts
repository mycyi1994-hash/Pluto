import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { Gno, snapshot } from '../src/sdk'
import { cachedDepth, clearDepth, recentDepth, warmWindow } from '../src/depthData'

const wide = snapshot('Onyx', 5000)
const narrow = snapshot('Onyx', 1000)
const active = 10n ** 17n
const delta = (tick: number) => BigInt(tick % 120 ? -tick : tick)

// Every tick is initialized. Return unsorted ticks and reverse each RPC batch.
function densePool(t: TestContext) {
  clearDepth()
  t.after(clearDepth)
  const batches: number[] = []
  let pending = 0
  let peak = 0
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    assert.equal(init.method, 'POST')
    const calls: { id: string; params: { data: string } }[] = JSON.parse(String(init.body))
    batches.push(calls.length)
    peak = Math.max(peak, ++pending)
    await Promise.resolve()
    pending--
    const replies = calls.map(({ id, params }) => {
      const q = atob(params.data)
      const args = q
        .slice(q.lastIndexOf('"') + 1, -1)
        .split(',')
        .slice(1)
        .map(Number)
      let fields = '(' + active + ' int64)'
      if (q.includes('GetInitializedTicksInRange')) {
        const [lo, hi] = args
        fields = ''
        for (let tick = Math.floor(hi / 60) * 60; tick >= lo; tick -= 60)
          fields += '(' + tick + ' int32)'
      } else if (q.includes('GetTickLiquidityNet')) fields = '(' + delta(args[0]) + ' int64)'
      return { id, result: { response: { ResponseBase: { Data: btoa(fields) } } } }
    })
    return Response.json(replies.reverse())
  })
  return { batches, peak: () => peak }
}

test('bounded parallel depth batches preserve every exact integer level and spot', async (t) => {
  const reads = densePool(t)
  const data = await new Gno('Onyx').depth(wide)
  assert.equal(reads.peak(), 3)
  assert.deepEqual(reads.batches.slice(0, 3), [2, 32, 32])
  assert.equal(reads.batches.length, 4)
  assert.equal(data.length, 55)
  assert.equal(data.find((d) => d.tick === wide.tick)?.liquidity, active)
  for (const { tick, liquidity } of data) {
    let expected = active
    for (let i = Math.min(wide.tick, tick) + 1; i <= Math.max(wide.tick, tick); i++) {
      if (i % 60 === 0) expected += tick > wide.tick ? delta(i) : -delta(i)
    }
    assert.equal(liquidity, expected)
  }
})

test('nested windows share pending and complete reads without extending the source TTL', async (t) => {
  const reads = densePool(t)
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const entry = cachedDepth('Onyx', wide)
  t.mock.timers.tick(31000)
  assert.equal(entry, cachedDepth('Onyx', snapshot('Onyx', 0)))
  const zoom = cachedDepth('Onyx', narrow)
  assert.equal(warmWindow('Onyx', 1000), undefined)
  const data = await zoom.promise
  assert.equal(reads.batches.length, 4)
  assert.deepEqual(data, await new Gno('Onyx').depth(narrow))
  assert.equal(recentDepth('Onyx', { ...narrow, tick: narrow.tick + 1 }), undefined)
  assert.equal(warmWindow('Mainnet', 500), undefined)
  t.mock.timers.tick(29000)
  const small = snapshot('Onyx', 500)
  assert.deepEqual(warmWindow('Onyx', 500), small)
  assert.deepEqual(recentDepth('Onyx', small), await cachedDepth('Onyx', small).promise)
  assert.equal(reads.batches.length, 7) // 4 wide and 3 independent comparison requests
  t.mock.timers.tick(1000)
  assert.equal(recentDepth('Onyx', small), undefined)
  assert.equal(warmWindow('Onyx', 1000), undefined)
  assert.notEqual(cachedDepth('Onyx', narrow), zoom)
  await cachedDepth('Onyx', narrow).promise
  assert.equal(warmWindow('Onyx', 2000), undefined)
})

test('refresh cancels obsolete depth and an old rejection cannot evict a newer read', async (t) => {
  clearDepth()
  t.after(clearDepth)
  t.mock.method(Gno.prototype, 'depth', function (this: Gno) {
    return new Promise((_, reject) => {
      this.signal!.addEventListener('abort', () => reject(new Error('cancelled')))
    })
  })
  const obsolete = cachedDepth('Onyx', wide)
  const child = cachedDepth('Onyx', narrow)
  clearDepth()
  const replacement = cachedDepth('Onyx', wide)
  await assert.rejects(obsolete.promise, /cancelled/)
  await assert.rejects(child.promise, /cancelled/)
  assert.equal(cachedDepth('Onyx', wide), replacement)
  clearDepth()
  await assert.rejects(replacement.promise, /cancelled/)
})
