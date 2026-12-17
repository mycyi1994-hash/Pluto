import { Gno, type Network } from './sdk'
import type { Market } from './math'

type Samples = Awaited<ReturnType<Gno['depth']>>
type Entry = { promise: Promise<Samples>; data?: Samples; expires: number }
const cache = new Map<string, Entry>()
export const depthKey = (network: Network, m: Market) =>
  [network, m.tick, m.lower, m.upper, m.spacing].join('/')
export function clearDepth() {
  cache.clear()
}

// Only the display chart is shared. Quotes and transaction checks always read the chain.
export function cachedDepth(network: Network, m: Market) {
  const key = depthKey(network, m)
  const found = cache.get(key)
  if (found && found.expires > Date.now()) return found
  if (cache.size >= 16) cache.delete(cache.keys().next().value!)
  const entry: Entry = { promise: new Gno(network).depth(m), expires: Date.now() + 30000 }
  cache.set(key, entry)
  entry.promise.then(
    (data) => {
      entry.data = data
    },
    () => {
      if (cache.get(key) === entry) cache.delete(key)
    },
  )
  return entry
}
export function recentDepth(network: Network, m: Market) {
  const entry = cache.get(depthKey(network, m))
  return entry && entry.expires > Date.now() ? entry.data : undefined
}
