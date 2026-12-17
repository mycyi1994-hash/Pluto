// Run with node --import tsx test/depthBenchmark.ts [--onyx]. Only public pool reads.
import assert from 'node:assert/strict'
import { Gno } from '../src/sdk'
import { cachedDepth, clearDepth } from '../src/depthData'

const network = process.argv.includes('--onyx') ? 'Onyx' : 'Mainnet'
const api = new Gno(network)
const [wide, narrow] = await Promise.all([2000, 1000].map((bps) => api.market(0, 10000000n, bps)))
assert.equal(wide.tick, narrow.tick, 'Pool moved between window reads, retry')

const fetchRPC = globalThis.fetch
let requests = 0
let queries = 0
globalThis.fetch = async (url, init) => {
  requests++
  queries += init?.method === 'POST' ? JSON.parse(String(init.body)).length : 1
  return fetchRPC(url, init)
}

const timings: Record<string, number[]> = {}
const measure = async (name: string, market: typeof wide) => {
  requests = queries = 0
  const start = performance.now()
  const chart = cachedDepth(network, market)
  assert.equal(cachedDepth(network, market), chart)
  const samples = await chart.promise
  const elapsed = performance.now() - start
  assert.equal(samples.length, 55)
  assert.ok(samples.some((d) => d.tick === market.tick))
  assert.ok(samples.every((d) => d.liquidity >= 0n))
  const label = name + ' (' + requests + ' requests, ' + queries + ' queries)'
  const times = (timings[label] ??= [])
  times.push(elapsed)
  return samples
}

try {
  for (let i = 0; i < 5; i++) {
    clearDepth()
    const samples = await measure('cold ±20%', wide)
    assert.deepEqual(await measure('repeat ±20%', wide), samples)
    await measure('zoom to ±10%', narrow)
  }
  console.log(network, 'tick', wide.tick, 'chart time after market lookup')
  for (const [name, times] of Object.entries(timings)) {
    const median = times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)]
    console.log(
      name,
      times.map((ms) => +ms.toFixed(3)),
      'median ms',
      +median.toFixed(3),
    )
  }
  const cached = await cachedDepth(network, narrow).promise
  assert.deepEqual(
    cached,
    await api.depth(narrow),
    'Zoom differs from independent read. Check for pool changes.',
  )
  console.log('All 55 zoomed samples matched an independent read.')
} finally {
  globalThis.fetch = fetchRPC
  clearDepth()
}
