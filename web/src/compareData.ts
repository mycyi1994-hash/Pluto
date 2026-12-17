import { boundaries, MAX, preset, scenario, split, type Market } from './math'
import { poolPrice } from './sdk'

export type Comparison = {
  m: Market
  amount: bigint
  input: number
  weights: number[]
  move: number
  range?: number
}

export function compareStrategies({ m, amount, input, weights, move, range }: Comparison) {
  if (typeof amount !== 'bigint' || amount <= 0n || amount > MAX || ![0, 1].includes(input))
    return { error: 'Enter a valid budget to compare strategies.' }
  if (!Number.isFinite(move) || Math.abs(move) > 50)
    return { error: 'Choose a price change between −50% and +50%.' }
  const single = weights.length === 1
  if (
    ![1, 3, 5, 9].includes(weights.length) ||
    !weights.some(Boolean) ||
    weights.some((w) => !Number.isInteger(w) || w < 0 || w > 100)
  )
    return { error: 'Draw at least one block to compare strategies.' }
  if (
    range !== undefined &&
    !(single ? [0, 200, 500, 1000, 2000] : [500, 1000, 2000, 5000]).includes(range)
  )
    return { error: 'Choose a supported price range.' }

  const p = poolPrice(m)
  if (!Number.isFinite(p) || p <= 0 || m.sqrt <= 0n) return { error: 'A valid pool price is required.' }
  const ticks = (m.upper - m.lower) / m.spacing
  const blockCount = single ? [9, 5, 3].find((n) => n <= ticks) : weights.length
  const initial = (Number(amount) / 1e6) * (input ? 1 : p)
  function model(name: string, shape: number[]) {
    const bounds = boundaries(m.lower, m.upper, m.spacing, shape.length)
    const budgets = split(amount, shape.map(BigInt))
    if (budgets.some((n, i) => shape[i] && !n)) return null
    // scenario() converts each block's initial value to the pool mix at p.
    // Use its gross budget so a different number of swaps can't bias one strategy.
    const bands = budgets.map((budget, index) => ({
      lo: bounds[index],
      hi: bounds[index + 1],
      index,
      amount: budget,
      x: input ? 0n : budget,
      y: input ? budget : 0n,
    }))
    const { value, il, active } = scenario(bands, p, move)
    return { name, shape, value, il, activePct: Math.min(100, (100 * active) / initial) }
  }
  try {
    const own = model('Your allocation', weights)
    if (!own) return { error: 'Increase your budget to fund every selected block.' }
    const rows = [own]
    const notes: string[] = []
    if (blockCount && range !== 0 && range !== 200) {
      for (const name of ['Spot', 'Curve', 'Bid-Ask']) {
        const row = model(name, preset(name, blockCount))
        if (row) rows.push(row)
        else notes.push(name + ' needs a larger budget.')
      }
    } else notes.push('Blocks are unavailable for this range.')
    if (!single) {
      if (range === 5000) notes.push('Single range is unavailable at ±50%.')
      else rows.push(model('Single range', [100])!)
    }
    if (rows.some((row) => ![row.value, row.il, row.activePct].every(Number.isFinite)))
      return { error: 'This pool price cannot be modeled.' }
    return { error: null, initial, next: p * (1 + move / 100), rows, notes }
  } catch {
    return { error: 'Widen the price range or select fewer blocks.' }
  }
}

type StrategyRow = NonNullable<ReturnType<typeof compareStrategies>['rows']>[number]
export type Criterion = 'value' | 'il' | 'activePct'
export function rankStrategies(rows: StrategyRow[], key: Criterion) {
  const own = rows[0][key]
  const scale = Math.max(...rows.map((row) => Math.abs(row[key])))
  // Ignore floating-point noise, notably when all strategies are at spot.
  const tolerance = key === 'value' ? scale * 1e-12 : 1e-10
  const delta = (row: StrategyRow) => (Math.abs(row[key] - own) <= tolerance ? 0 : row[key] - own)
  const ranked = rows.map((row) => ({
    ...row,
    delta: delta(row),
    rank: 1 + rows.filter((other) => other[key] - row[key] > tolerance).length,
  }))
  const competitors = ranked.slice(1).sort((a, b) => a.rank - b.rank)
  return {
    own: ranked[0],
    competitors,
    maxGap: Math.max(0, ...competitors.map((r) => Math.abs(r.delta))),
  }
}
