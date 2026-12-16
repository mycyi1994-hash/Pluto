export type StrategyData = { input: number; range: number; weights: number[] }

// Canonical fragment: #strategy=<deposit token>.<range in bps>.<relative block weights>.
// A single 100 denotes Single range. A lone funded block still retains all zero-weight neighbours.
export function decodeStrategy(hash: string): StrategyData | null {
  if (typeof hash !== 'string' || hash.length > 52) return null
  const match = /^#strategy=([01])\.(0|[1-9]\d{2,3})\.(\d{1,3}(?:-\d{1,3}){0,8})$/.exec(hash)
  if (!match) return null
  const input = Number(match[1]),
    range = Number(match[2]),
    weights = match[3].split('-').map(Number)
  if (weights.join('-') !== match[3] || weights.some((w) => w > 100) || !weights.some(Boolean))
    return null
  if (weights.length === 1) {
    if (weights[0] !== 100 || ![0, 200, 500, 1000, 2000].includes(range)) return null
  } else if (![3, 5, 9].includes(weights.length) || ![500, 1000, 2000, 5000].includes(range)) return null
  return { input, range, weights }
}

export function encodeStrategy({ input, range, weights }: StrategyData): string | null {
  if (
    !Number.isInteger(input) ||
    !Number.isInteger(range) ||
    !Array.isArray(weights) ||
    weights.length > 9 ||
    !weights.every(Number.isInteger)
  )
    return null
  const hash = '#strategy=' + input + '.' + range + '.' + weights.join('-')
  return decodeStrategy(hash) ? hash : null
}

export function strategyLink(url: string, data: StrategyData): string | null {
  const hash = encodeStrategy(data)
  if (!hash) return null
  const { origin, pathname, protocol } = new URL(url)
  return protocol === 'http:' || protocol === 'https:' ? origin + pathname + hash : null
}

export const strategyLimit = 10
export function readStrategies(value: string | null): string[] {
  if (!value || value.length > 1024) return []
  try {
    const items: unknown = JSON.parse(value)
    if (Array.isArray(items))
      return [...new Set<string>(items.filter((item) => decodeStrategy(item)))].slice(0, strategyLimit)
  } catch {
    // A damaged local list should never prevent opening a shared strategy.
  }
  return []
}
