const blocks = 16
const ranges = 9

// Divide the design into 144 equal parts. Each drawn block spans 9 parts and
// each execution range spans 16. Integer edges keep mirrored overlaps exact.
function overlap(i: number, j: number) {
  const left = Math.max(i * ranges, j * blocks)
  const right = Math.min((i + 1) * ranges, (j + 1) * blocks)
  return Math.max(0, right - left)
}

export function rangesForBlock(i: number, n: number): number[] {
  if (!Number.isInteger(i) || i < 0 || i >= n) return []
  if (n !== blocks) return [1, 3, 5, 9].includes(n) ? [i] : []
  const indices: number[] = []
  for (let j = 0; j < ranges; j++) if (overlap(i, j)) indices.push(j)
  return indices
}

export function toRanges(weights: number[]): number[] {
  if (![1, 3, 5, 9, blocks].includes(weights.length)) throw RangeError('Unsupported block count.')
  for (const weight of weights)
    if (!Number.isInteger(weight) || weight < 0 || weight > 100)
      throw RangeError('Block weights must be integers from 0 to 100.')
  if (weights.length !== blocks) return weights.slice()

  const totals = Array.from({ length: ranges }, (_, j) =>
    weights.reduce((sum, weight, i) => sum + weight * overlap(i, j), 0),
  )
  // v11 accepts relative integer weights. Use its full precision, retaining
  // every funded range. Leave an empty drawing empty for allocation validation.
  const peak = Math.max(...totals)
  if (!peak) return totals
  return totals.map((v) => (v ? Math.max(1, Math.round((100 * v) / peak)) : 0))
}
