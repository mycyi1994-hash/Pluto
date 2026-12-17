import { type Gno, validAddress, validID } from './sdk'
import { decodeMint } from './tracking'

type Mint = ReturnType<typeof decodeMint>
type Page = { mints: Mint[]; incomplete: boolean; next?: string }
const pageSize = 12
const concurrency = 4

// v11 only indexes strategies by a global, increasing uint64 ID. PositionsOf
// includes singles and closed NFTs, so use it to check each historical mint.
// Current ownership and authority require separate live position reads.
export async function discoverStrategies(
  api: Gno,
  owner: string,
  ids: string[],
  before?: string,
): Promise<Page> {
  api.signal?.throwIfAborted()
  const page: Page = { mints: [], incomplete: false }
  if (
    api.version !== 'v11' ||
    typeof owner !== 'string' ||
    !validAddress(owner) ||
    !Array.isArray(ids) ||
    (before !== undefined && (typeof before !== 'string' || !validID(before)))
  )
    return { mints: [], incomplete: true }
  if (!ids.length) return page
  const history = new Set(ids)
  for (const id of history)
    if (typeof id !== 'string' || !validID(id)) return { mints: [], incomplete: true }

  const realm = api.contract.realm
  let newest: bigint
  if (before !== undefined) {
    // Exclusive cursor keeps newer mints from shifting subsequent pages.
    newest = BigInt(before) - 1n
  } else {
    try {
      const count = await api.values(realm + '.StrategyCount()')
      api.signal?.throwIfAborted()
      if (count.length !== 1 || typeof count[0] !== 'string' || (count[0] !== '0' && !validID(count[0])))
        return { mints: [], incomplete: true }
      newest = BigInt(count[0])
    } catch {
      api.signal?.throwIfAborted()
      return { mints: [], incomplete: true }
    }
  }

  const pending: string[] = []
  for (let id = newest; id > 0n && pending.length < pageSize; id--) pending.push(String(id))
  if (newest > BigInt(pageSize)) page.next = pending.at(-1)
  const seen = new Set<string>()
  const conflicts = new Set<string>()
  for (let start = 0; start < pending.length; start += concurrency) {
    const batch = pending.slice(start, start + concurrency)
    const reads = await Promise.allSettled(
      batch.map(async (id) => decodeMint(id, await api.values(realm + '.GetStrategy(' + id + ')'))),
    )
    api.signal?.throwIfAborted()
    for (const read of reads) {
      if (read.status === 'rejected') {
        page.incomplete = true
        continue
      }
      const mint = read.value
      if (mint.owner !== owner) continue
      if (!mint.positions.every((p) => history.has(p.id))) {
        page.incomplete = true
        continue
      }
      for (const p of mint.positions) {
        if (seen.has(p.id)) conflicts.add(p.id)
        seen.add(p.id)
      }
      page.mints.push(mint)
    }
  }
  // Never choose arbitrarily between two records claiming the same NFT.
  if (conflicts.size) {
    page.incomplete = true
    page.mints = page.mints.filter((mint) => !mint.positions.some((p) => conflicts.has(p.id)))
  }
  return page
}
