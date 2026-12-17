import type { Quote } from './sdk'
import { resultIDs, type simulate } from './simulate'

type Simulation = Awaited<ReturnType<typeof simulate>>
type Budget = Pick<Quote, 'rows' | 'direct' | 'swap' | 'minimum'> & {
  s: Pick<Quote['s'], 'amount' | 'input'>
}

// Include router proceeds above the minimum. The latter alone funds the mints.
export function reconcile(q: Budget, tx: Omit<Simulation, 'storage'>) {
  const ids = resultIDs(tx.output)
  if (ids.length !== q.rows.length || new Set(ids).size !== ids.length) return null
  const d = tx.direct
  if (!q.direct) {
    const single = tx.single
    if (!single || (q.s.input ? single.refundY : single.refundX) > q.s.amount) return null
    if (single.strategy) {
      if (single.sold !== q.swap || single.received === undefined || single.received < q.minimum)
        return null
      const keep = q.s.amount - q.swap
      const inLeft = q.s.input ? single.refundY : single.refundX
      const outLeft = q.s.input ? single.refundX : single.refundY
      if (
        inLeft > keep ||
        outLeft > single.received ||
        (inLeft === keep && outLeft === single.received)
      )
        return null
    }
    return single
  }
  if (!d || d.sold !== q.swap || d.received < q.minimum) return null
  const left = q.s.amount - d.sold
  const refundX = (q.s.input ? d.received : left) - d.usedX
  const refundY = (q.s.input ? left : d.received) - d.usedY
  return refundX >= 0n && refundY >= 0n ? { refundX, refundY } : null
}

// Reference rate of one micro-GNOT per 1,000 gas. Always round the fee up.
// Only Deposit can send native coins in the Studio transaction builder.
export function requiredNative(sends: string[], gas: number) {
  if (!Number.isSafeInteger(gas) || gas <= 0) return null
  let required = (BigInt(gas) + 999n) / 1000n
  for (const send of sends) {
    if (!send) continue
    const match = /^(\d+)ugnot$/.exec(send)
    if (!match) return null
    required += BigInt(match[1])
  }
  return required
}
