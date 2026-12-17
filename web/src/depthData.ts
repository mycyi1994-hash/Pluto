import { Gno, type Network } from './sdk'
import type { Market } from './math'

type Samples = Awaited<ReturnType<Gno['depth']>>
type Entry = {
  network: Network
  market: Market
  promise: Promise<Samples>
  data?: Samples
  sample?: (lower: number, upper: number) => Samples
  expires: number
  controller: AbortController
}
const cache = new Map<string, Entry>()
const lower = (m: Market) => Math.max(m.lower, m.tick - 2500)
const upper = (m: Market) => Math.min(m.upper, m.tick + 2500)
export const depthKey = (network: Network, m: Market) =>
  [network, m.tick, lower(m), upper(m), m.spacing].join('/')
export function clearDepth() {
  for (const entry of cache.values()) entry.controller.abort()
  cache.clear()
}

function covering(network: Network, m: Market) {
  for (const entry of cache.values()) {
    const source = entry.market
    if (
      entry.network === network &&
      entry.expires > Date.now() &&
      source.tick === m.tick &&
      source.spacing === m.spacing &&
      lower(source) <= lower(m) &&
      upper(source) >= upper(m)
    )
      return entry
  }
}

// Only the display chart is shared. Quotes and transaction checks always read the chain.
export function cachedDepth(network: Network, m: Market) {
  const key = depthKey(network, m)
  const found = cache.get(key)
  if (found && found.expires > Date.now()) return found
  const source = covering(network, m)
  const controller = source?.controller ?? new AbortController()
  const entry: Entry = {
    network,
    market: m,
    controller,
    expires: Infinity, // Keep slow in-flight reads shared until they settle.
    promise: source
      ? source.promise.then(() => {
          entry.sample = source.sample
          return source.sample!(lower(m), upper(m))
        })
      : new Gno(network, controller.signal).depth(m, (sample) => (entry.sample = sample)),
  }
  if (cache.size >= 16) cache.delete(cache.keys().next().value!)
  cache.set(key, entry)
  entry.promise.then(
    (data) => {
      entry.data = data
      entry.expires = source?.expires ?? Date.now() + 30000
    },
    () => {
      if (cache.get(key) === entry) cache.delete(key)
    },
  )
  return entry
}
export function recentDepth(network: Network, m: Market) {
  const entry = cache.get(depthKey(network, m))
  if (entry && entry.expires > Date.now()) return entry.data
  return covering(network, m)?.sample?.(lower(m), upper(m))
}

// While Pools checks the current price, show an already loaded chart at the
// selected width. This display-only projection never feeds a quote.
export function warmWindow(network: Network, width: number) {
  const latest = [...cache.values()]
    .filter((e) => e.network === network && e.data && e.expires > Date.now())
    .sort((a, b) => b.expires - a.expires)[0]
  if (!latest) return
  const m = latest.market
  const edge = (bps: number) => (m.tick + Math.log1p(bps / 10000) / Math.log(1.0001)) / m.spacing
  const window = {
    ...m,
    lower: Math.floor(edge(-width)) * m.spacing,
    upper: Math.ceil(edge(width)) * m.spacing,
  }
  if (covering(network, window)?.data) return window
}

// Use whole decades and an explicit baseline so a single spike cannot hide the rest of the pool.
// Both scales are for display only. Tooltips and amounts keep the original integer liquidity.
export function depthScale(samples: { liquidity: bigint }[], preference?: boolean) {
  const values = samples.map(({ liquidity }) => Number(liquidity))
  const peak = Math.max(1, ...values)
  const low = Math.min(peak, ...values.filter((n) => n > 0))
  const log = preference ?? peak / low >= 25
  const bottom = Math.floor(Math.log10(low)) - 1
  const top = Math.ceil(Math.log10(peak))
  const axis = Array.from({ length: top - bottom + 1 }, (_, i) => bottom + i).filter(
    (_, i) => i === top - bottom || i % Math.ceil((top - bottom) / 4) === 0,
  )
  const heights = values.map((n) =>
    n === 0 ? 0 : 100 * (log ? (Math.log10(n) - bottom) / (top - bottom) : n / peak),
  )
  return { log, axis, heights, bottom, top }
}
