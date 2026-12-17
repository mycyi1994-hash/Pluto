import evidence from '../../docs/evidence/mainnet-v11.json'
import { receipt } from './simulate'
// Historical estimates are off-chain. Only receipt fields can be checked by RPC.
export const source =
  'https://github.com/mycyi1994-hash/Pluto/blob/5c7773291864f9efbdb563bd32c8cb7f3b0b55d5/README.md#verified-on-mainnet'
export const records = [
  {
    action: 'Zap in',
    position: '#1604',
    height: 2327177,
    gas: 331491627,
    hash: 'EHNRT2zDf9CrjMt6LedLnkkglYmHKl3wy1C9A6n/B8I=',
    output: '(1604 uint64)\n("40563725" string)\n(0 int64)\n(13 int64)',
  },
  {
    action: 'Zap out',
    position: '#1604',
    height: 2327182,
    gas: 275234838,
    hash: 'rNC8bPZPaiHzRDkyAi1oRt/QlAU/dsy88tYoPyHcCXg=',
    quote: 1990682,
    paid: 1990688,
  },
  {
    action: 'Zap in',
    position: '#1605',
    height: 2327359,
    gas: 331583106,
    hash: '/xiQmJYyO8EoWSbwUwLU5bf32G8sW5ea/0GlXhKc3qs=',
    output: '(1605 uint64)\n("60845589" string)\n(0 int64)\n(22 int64)',
  },
  {
    action: 'Add to',
    position: '#1605',
    height: 2327368,
    gas: 300742448,
    hash: '39RrFwXZx2TYJpaDd3u97qDuRNZ8gkxeKoDZcWWtXGw=',
    output: '("20281862" string)\n(1 int64)\n(0 int64)',
  },
  {
    action: 'Rebalance',
    position: '#1605 → #1606',
    height: 2327370,
    gas: 367352220,
    hash: 'HoXY/uYRcd8bnu17U3za10coDVINeXrmKTPqCv0QZUY=',
    output: '(1606 uint64)\n("246477939" string)\n(0 int64)\n(0 int64)',
  },
  {
    action: 'Zap out',
    position: '#1606',
    height: 2327409,
    gas: 247131243,
    hash: '+Ive/lxFBjQ8WqJ8sZWq77TD5CKB4txm71X1+YCJLJM=',
    quote: 3981366,
    paid: 3981376,
  },
]
export const strategyReceipts = [
  evidence.transactions.ZapInBlocks,
  evidence.transactions.ZapOutMany,
].map((tx) => ({ ...tx, position: tx.ids.map((id) => '#' + id).join(', '), hash: tx.tx }))
export const allReceipts = [...strategyReceipts, ...records]
export type Status = 'Recorded' | 'Checking' | 'Matched' | 'Mismatch' | 'Unavailable'
export async function verify(tx: (typeof records)[number], signal: AbortSignal): Promise<Status> {
  try {
    const result = await receipt('Mainnet', tx.hash, signal)
    const expected = tx.output ?? '(' + tx.paid + ' int64)\n(0 int64)'
    return String(result.height) === String(tx.height) &&
      result.gas === tx.gas &&
      result.output.trim() === expected
      ? 'Matched'
      : 'Mismatch'
  } catch (error) {
    return error instanceof Error && /hash mismatch|transaction reverted/i.test(error.message)
      ? 'Mismatch'
      : 'Unavailable'
  }
}
