import type { Review } from './main'
import { Gno, deadline, depositCalls, estimate, type Account, type Holding } from './sdk'
import { preflight } from './preflight'
import { requiredNative } from './review'
import { readStrategy } from './tracking'
import { simulate } from './simulate'

type Simulation = Awaited<ReturnType<typeof simulate>>
type ReviewState = Pick<
  Review,
  'calls' | 'at' | 'quote' | 'previous' | 'batch' | 'strategyId' | 'group' | 'account'
>
const changed = (what: string): never => {
  throw Error(what + ' changed. Close and review again.')
}
export function sameAccount(old: Account, fresh: Account) {
  if (old.network !== fresh.network || old.owner !== fresh.owner || old.version !== fresh.version)
    changed('Wallet or network')
  if (old.native !== fresh.native || old.balance.join() !== fresh.balance.join()) changed('Balance')
  if (old.allow.join() !== fresh.allow.join()) changed('Token approval')
}
function samePosition(old: Holding, fresh: Holding, owner: string) {
  if (
    fresh.owner !== owner ||
    old.owner !== owner ||
    old.id !== fresh.id ||
    old.version !== fresh.version ||
    old.network !== fresh.network
  )
    changed('Position owner')
  if (old.approved !== fresh.approved) changed('NFT approval')
  if (old.price !== fresh.price || old.tick !== fresh.tick) changed('Pool price')
  if (
    old.lo !== fresh.lo ||
    old.hi !== fresh.hi ||
    old.liquidity !== fresh.liquidity ||
    old.x !== fresh.x ||
    old.y !== fresh.y ||
    old.f0 !== fresh.f0 ||
    old.f1 !== fresh.f1
  )
    changed('Liquidity or accrued fees')
}
export function reserve(calls: Review['calls'], simulation: Simulation) {
  const required = requiredNative(
    calls.map((c) => c.value.send),
    simulation.gas,
  )
  return required === null ? null : required + (simulation.storage?.locked ?? 0n)
}

// The reviewed calls stay frozen, including their original deadline. Never
// silently reprice a deposit or replace an approval while opening the wallet.
export async function recheck(api: Gno, r: ReviewState, shown: Simulation, run = simulate) {
  deadline(r.at)
  const original = r.account
  if (
    !original ||
    original.network !== api.network ||
    original.version !== api.version ||
    !r.calls.length ||
    r.calls.some((c) => c.value.caller !== original.owner)
  )
    return changed('Account')
  const [current, next] = await Promise.all([
    api.wallet(original.owner),
    r.quote
      ? estimate(api, r.quote.s)
      : r.strategyId
        ? readStrategy(api, r.strategyId)
        : r.batch
          ? Promise.all(r.batch.map((p) => api.position(p.id)))
          : r.previous
            ? api.position(r.previous.id)
            : Promise.reject(Error('Missing review context.')),
  ])
  sameAccount(original, current)
  if (Array.isArray(next)) {
    if (!r.batch?.length || next.length !== r.batch.length) return changed('Selection')
    next.forEach((p, i) => samePosition(r.batch![i], p, current.owner))
  } else if ('rows' in next && 'mint' in next) {
    const old = r.group
    if (
      !old ||
      !next.totals ||
      next.unknown ||
      !next.open ||
      next.mint.owner !== current.owner ||
      next.mint.height !== old.mint.height ||
      next.rows.length !== old.rows.length
    )
      return changed('Strategy')
    next.rows.forEach((row, i) => {
      const previous = old.rows[i]
      if (row.id !== previous.id || row.status !== previous.status || !!row.p !== !!previous.p)
        changed('Strategy membership')
      if (row.p && previous.p) samePosition(previous.p, row.p, current.owner)
    })
  } else if ('s' in next) {
    const q = r.quote
    if (
      !q ||
      q.m.sqrt !== next.m.sqrt ||
      q.m.tick !== next.m.tick ||
      q.received !== next.received ||
      q.minimum !== next.minimum ||
      q.swap !== next.swap ||
      q.rows.length !== next.rows.length ||
      q.rows.some((v, i) => {
        const w = next.rows[i]
        return v.lo !== w.lo || v.hi !== w.hi || v.x !== w.x || v.y !== w.y || v.amount !== w.amount
      }) ||
      JSON.stringify(depositCalls({ ...next, at: r.at }, current)) !== JSON.stringify(r.calls)
    )
      changed('Price or allocation')
  } else if (r.previous) samePosition(r.previous, next, current.owner)
  else changed('Position')
  const again = await run(api.network, r.calls, api.signal)
  if (
    again.output !== shown.output ||
    again.storage?.locked !== shown.storage?.locked ||
    again.storage?.released !== shown.storage?.released
  )
    changed('Simulation result')
  const budget = preflight(api.network, r.calls, current.native)
  const required = reserve(r.calls, again)
  if (budget.feeShort || required === null || current.native < required || again.gas > budget.gas)
    throw Error('Insufficient network reserve. Refresh balances.')
  deadline(r.at)
}
