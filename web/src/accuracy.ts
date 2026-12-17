import quotes from '../../docs/evidence/mainnet-v11-previews.json'
import receipts from '../../docs/evidence/mainnet-v11.json'
import { MAX, SCALE } from './math'
import { contracts, networks } from './sdk'

// Include the original off-chain record, including both subsequent transaction hashes.
export const quoteSource =
  'data:application/json;charset=utf-8,' +
  encodeURIComponent(JSON.stringify(quotes, null, 2) + '\n')

const quantities = [
  ['Swap input', 'wugnot'],
  ['Swap output', 'GNS'],
  ['Entry refund', 'wugnot'],
  ['Entry refund', 'GNS'],
  ['Exit payout', 'wugnot'],
  ['Exit remainder', 'GNS'],
] as const

// Each call has its own pre-sign simulation. Ignore the three NFT approval
// returns on exit, but never interpret a missing or invalid amount as zero.
function amounts(entry: string, exit: string, ids: string[]) {
  const incoming = entry.trim().split(/\n+/)
  const outgoing = exit.trim().split(/\n+/)
  if (
    incoming.length !== 6 ||
    incoming[0] !== '(1 uint64)' ||
    incoming[1] !== '("nfts:' + ids.join(',') + '" string)' ||
    outgoing.length !== ids.length + 2 ||
    outgoing.slice(0, ids.length).some((line) => line !== '(undefined)')
  )
    return null
  const result: bigint[] = []
  for (const line of [...incoming.slice(2), ...outgoing.slice(-2)]) {
    const raw = /^\((\d+) int64\)$/.exec(line)
    if (!raw || BigInt(raw[1]) > MAX) return null
    result.push(BigInt(raw[1]))
  }
  return result
}

export function compareStrategy(preview = quotes, evidence = receipts) {
  const { ZapInBlocks: entry, ZapOutMany: exit } = evidence.transactions
  const { ZapInBlocks: enterQuote, ZapOutMany: exitQuote } = preview.previews
  if (
    preview.network !== networks.Mainnet.chain ||
    preview.path !== contracts.v11.realm ||
    evidence.network !== preview.network ||
    evidence.path !== preview.path ||
    entry.strategy !== '1' ||
    entry.ids.join(',') !== exit.ids.join(',') ||
    enterQuote.subsequent_tx !== entry.tx ||
    exitQuote.subsequent_tx !== exit.tx
  )
    return null

  const simulated = amounts(enterQuote.output, exitQuote.output, entry.ids)
  const recorded = amounts(entry.output, exit.output, entry.ids)
  if (!simulated || !recorded) return null
  return quantities.map(([label, token], index) => {
    const quote = simulated[index]
    const executed = recorded[index]
    const difference = executed >= quote ? executed - quote : quote - executed
    return { label, token, quote, executed, difference }
  })
}

export const tokenAmount = (value: bigint) =>
  String(value / SCALE) + '.' + String(value % SCALE).padStart(6, '0')
