import { MAX } from './math'
import type { Network } from './sdk'

export type StrategyData = {
  network: Network
  amount: bigint
  input: number
  range: number
  weights: number[]
}

// Same proportions as the 1/4/1 mainnet strategy, scaled for the editable chart.
export const exampleStrategy: StrategyData = {
  network: 'Mainnet',
  amount: 100_000n,
  input: 0,
  range: 1000,
  weights: [20, 80, 20],
}

// v2 prepends network and integer micro-units to the original token.range.weights.
// Unversioned links always opened on Onyx with a budget of 2.
// A single 100 denotes Single range. A lone funded block still retains all zero-weight neighbours.
export function decodeStrategy(hash: string): StrategyData | null {
  if (typeof hash !== 'string' || hash.length > 83) return null
  const match =
    /^#strategy=(?:v2\.(Mainnet|Onyx)\.([1-9]\d{0,18})\.)?([01])\.(0|[1-9]\d{2,3})\.(\d{1,3}(?:-\d{1,3}){0,8})$/.exec(
      hash,
    )
  if (!match) return null
  const [, chain, micros, token, bps, blocks] = match
  const network = chain === 'Mainnet' ? 'Mainnet' : 'Onyx',
    amount = micros ? BigInt(micros) : 2_000_000n,
    input = Number(token),
    range = Number(bps),
    weights = blocks.split('-').map(Number)
  if (
    amount > MAX ||
    weights.join('-') !== blocks ||
    weights.some((w) => w > 100) ||
    !weights.some(Boolean)
  )
    return null
  if (weights.length === 1) {
    if (weights[0] !== 100 || ![0, 200, 500, 1000, 2000].includes(range)) return null
  } else if (![3, 5, 9].includes(weights.length) || ![500, 1000, 2000, 5000].includes(range)) return null
  return { network, amount, input, range, weights }
}

export function encodeStrategy({ network, amount, input, range, weights }: StrategyData): string | null {
  if (
    (network !== 'Mainnet' && network !== 'Onyx') ||
    typeof amount !== 'bigint' ||
    amount <= 0n ||
    amount > MAX ||
    !Number.isInteger(input) ||
    !Number.isInteger(range) ||
    !Array.isArray(weights) ||
    weights.length > 9 ||
    !weights.every(Number.isInteger)
  )
    return null
  const hash = '#strategy=v2.' + [network, amount, input, range, weights.join('-')].join('.')
  return decodeStrategy(hash) ? hash : null
}

export function strategyLink(url: string, data: StrategyData): string | null {
  const hash = encodeStrategy(data)
  if (!hash) return null
  try {
    const { origin, pathname, protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:' ? origin + pathname + hash : null
  } catch {
    return null
  }
}

export const strategyLimit = 10
export function readStrategies(value: string | null): string[] {
  if (!value || value.length > 1024) return []
  try {
    const items: unknown = JSON.parse(value)
    if (!Array.isArray(items)) return []
    // Normalize older saves so loading and saving the same recipe never uses two slots.
    const unique = new Set<string>()
    for (const item of items) {
      const strategy = decodeStrategy(item)
      if (strategy) unique.add(encodeStrategy(strategy)!)
      if (unique.size === strategyLimit) break
    }
    return Array.from(unique)
  } catch {
    // A damaged local list should never prevent opening a shared strategy.
  }
  return []
}
