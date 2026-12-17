// Read-only .app/simulate for plain MsgCall batches. Gno v1.9.0 vm.proto,
// std.proto and abci.proto. The signature slot is deliberately blank.
import { networks, contracts, validID, type Network, type Call } from './sdk'
import { MAX } from './math'
function isFunnel(c: Call) {
  return (
    c.value.pkg_path === contracts.v11.realm ||
    c.value.pkg_path === contracts.v9.realm ||
    c.value.pkg_path === contracts.v10.realm
  )
}
function varint(n: number) {
  const out: number[] = []
  while (n >= 128) {
    out.push(128 + (n % 128))
    n = Math.floor(n / 128)
  }
  return [...out, n]
}
function field(index: number, v: string | number[]) {
  const data = typeof v === 'string' ? [...new TextEncoder().encode(v)] : v
  return [index * 8 + 2, ...varint(data.length), ...data]
}
// For read-only simulation only. Reserve headroom over observed v11 gas for
// each range/exit and each independent call. Never use a wallet's full balance.
export function simulationGas(calls: Call[]) {
  let budget = 65_000_000 * calls.length
  for (const call of calls.filter(isFunnel)) {
    const { func, args } = call.value
    if (func === 'ZapInBlocks') {
      const ranges = args[5].split(',').length
      budget += 290_000_000 + 85_000_000 * ranges
    } else if (func === 'ZapOutMany') {
      budget += 455_000_000 + 120_000_000 * args[0].split(',').length
    } else budget += 400_000_000
  }
  return Math.min(3_000_000_000, Math.max(550_000_000, budget))
}
export function encode(calls: Call[], n: Network) {
  const msgs = calls.flatMap(({ type, value: v }) => {
    const msg = [
      ...field(1, v.caller),
      ...(v.send ? field(2, v.send) : []),
      ...field(4, v.pkg_path),
      ...field(5, v.func),
      ...v.args.flatMap((a) => field(6, a)),
    ]
    return field(1, [...field(1, type), ...field(2, msg)])
  })
  const gas = simulationGas(calls)
  return Uint8Array.from([
    ...msgs,
    ...field(2, [8, ...varint(gas * 2), ...field(2, Math.ceil(gas / 1000) + 'ugnot')]),
    ...field(3, []),
    ...field(4, 'Funnel • ' + n),
  ])
}
function unpack(bytes: Uint8Array, events?: Uint8Array[]) {
  const result = new Map<number, Uint8Array>()
  let i = 0
  function read() {
    let n = 0
    for (let shift = 1; shift <= 2 ** 49 && i < bytes.length; shift *= 128) {
      const b = bytes[i++]
      n += (b & 127) * shift
      if (b < 128) return n
    }
    throw Error('Invalid simulation data')
  }
  let gas = 0,
    withheld = false
  while (i < bytes.length) {
    const k = read(),
      index = Math.floor(k / 8)
    if (k % 8 === 0) {
      const v = read()
      if (index === 3) gas = v / 2
      if (index === 4) withheld = v !== 0
    } else if (k % 8 === 2) {
      const len = read()
      if (i + len > bytes.length) throw Error('Incomplete simulation')
      const part = bytes.slice(i, i + len)
      if (index === 3) events?.push(part)
      result.set(index, part)
      i += len
    } else throw Error('Unsupported simulation data')
  }
  return { result, gas, withheld }
}
// ABCI ResponseBase.Events repeats field 3. Each event is an Any with a type URL
// and a payload. Gross locks are needed before a refund can be relied on.
export function storageEvents(events: Uint8Array[]) {
  let locked = 0n,
    released = 0n,
    known = false
  const decode = new TextDecoder()
  for (const event of events) {
    const envelope = unpack(event).result
    const type = decode.decode(envelope.get(1))
    if (type !== '/tm.StorageDepositEvent' && type !== '/tm.StorageUnlockEvent') continue
    const { result, withheld } = unpack(envelope.get(2) ?? new Uint8Array())
    const amount = /^(\d{1,19})ugnot$/.exec(decode.decode(result.get(2)))
    if (!amount || BigInt(amount[1]) > MAX) throw Error('Invalid storage amount.')
    known = true
    if (type === '/tm.StorageDepositEvent') locked += BigInt(amount[1])
    else if (!withheld) released += BigInt(amount[1])
  }
  return known ? { locked, released } : undefined
}
export async function simulate(network: Network, calls: Call[], signal?: AbortSignal) {
  const hex = Array.from(encode(calls, network), (n) => n.toString(16).padStart(2, '0')).join('')
  const url = networks[network].rpc + '/abci_query?path=%22.app/simulate%22&data=0x' + hex
  const r = await fetch(url, {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
    cache: 'no-store',
  })
  if (!r.ok) throw Error('Simulation unavailable (' + r.status + '). Try fewer blocks.')
  const b = (await r.json()).result?.response
  if (!b?.Value || b.ResponseBase?.Error)
    throw Error(b?.ResponseBase?.Log?.slice(0, 180) || 'No simulation result.')
  const { result, gas } = unpack(Uint8Array.from(atob(b.Value), (s) => s.charCodeAt(0)))
  const events: Uint8Array[] = []
  const tx = unpack(result.get(1) ?? new Uint8Array(), events).result
  const decode = (id: number) => new TextDecoder().decode(tx.get(id))
  if (tx.has(1) || !Number.isSafeInteger(gas) || gas <= 0 || !result.has(1))
    throw Error(
      decode(4).split('success:false').at(-1)?.slice(0, 320) || 'Transaction simulation failed.',
    )
  const output = decode(2)
  return { gas, output, storage: storageEvents(events), ...execution(calls, output) }
}

// A successful ABCI envelope alone cannot tell the review how much was
// deposited. Mint returns actual amounts, while Funnel ZapIn returns refunds.
export function execution(calls: Call[], output: string) {
  const mints = calls.filter((c) => c.value.func === 'Mint')
  let direct: { sold: bigint; received: bigint; usedX: bigint; usedY: bigint } | undefined
  let single:
    | { refundX: bigint; refundY: bigint; strategy?: string; sold?: bigint; received?: bigint }
    | undefined
  const strategyCall = calls.find((c) => c.value.func === 'ZapInBlocks')
  if (strategyCall) {
    const groups = [
      ...output.matchAll(
        /\((\d+) uint64\)\s+\("nfts:([\d,]+)" string\)\s+\((\d+) int64\)\s+\((\d+) int64\)\s+\((\d+) int64\)\s+\((\d+) int64\)/g,
      ),
    ]
    if (
      groups.length !== 1 ||
      calls.filter(isFunnel).length !== 1 ||
      mints.length ||
      strategyCall.value.pkg_path !== contracts.v11.realm
    )
      throw Error('Incomplete strategy result.')
    const [, id, raw, sold, received, dx, dy] = groups[0]
    const ids = raw.split(','),
      count = strategyCall.value.args[5].split(',').filter((v) => Number(v) > 0).length
    if (
      !validID(id) ||
      ids.length !== count ||
      !ids.every(validID) ||
      new Set(ids).size !== count ||
      [sold, received, dx, dy].some((x) => BigInt(x) > MAX) ||
      BigInt(sold) > BigInt(strategyCall.value.args[1]) ||
      (BigInt(sold) === 0n) !== (BigInt(received) === 0n)
    )
      throw Error('Invalid strategy settlement.')
    single = {
      strategy: id,
      sold: BigInt(sold),
      received: BigInt(received),
      refundX: BigInt(dx),
      refundY: BigInt(dy),
    }
    return { single, direct }
  }
  if (mints.length) {
    const actual = [
      ...output.matchAll(
        /\((\d+) uint64\)\s+\("(\d+)" string\)\s+\("(\d+)" string\)\s+\("(\d+)" string\)/g,
      ),
    ]
    if (actual.length !== mints.length || new Set(actual.map((m) => m[1])).size !== mints.length)
      throw Error('Incomplete or duplicate simulated mints. Refresh your quote.')
    const swap = calls.find((c) => c.value.func === 'ExactInSwapRoute')
    let sold = 0n,
      received = 0n,
      usedX = 0n,
      usedY = 0n
    if (swap) {
      const route = output
        .slice(0, actual[0].index)
        .match(/\("(\d+)" string\)\s+\("(\d+)" string\)/)
      if (!route) throw Error('Missing simulated swap amounts.')
      sold = BigInt(route[1])
      received = BigInt(route[2])
      if (
        sold !== BigInt(swap.value.args[2]) ||
        received < BigInt(swap.value.args[5]) ||
        received > MAX
      )
        throw Error('Simulated swap outside the reviewed limits.')
    }
    for (const [i, m] of actual.entries()) {
      const [x, y, minX, minY] = mints[i].value.args.slice(5, 9).map(BigInt)
      const dx = BigInt(m[3]),
        dy = BigInt(m[4])
      if (!validID(m[1]) || BigInt(m[2]) === 0n || dx < minX || dx > x || dy < minY || dy > y)
        throw Error('Simulated mint outside the reviewed limits.')
      usedX += dx
      usedY += dy
    }
    direct = { sold, received, usedX, usedY }
  } else {
    // Every Funnel call ends with two int64 amounts. ZapOut returns payout
    // and remainder, while the other actions return two refunds after liquidity.
    const actions = calls.filter(isFunnel)
    const results = [
      ...output.matchAll(
        /(?:\((\d+) uint64\)\s+)?(?:\("(\d+)" string\)\s+)?\((\d+) int64\)\s+\((\d+) int64\)/g,
      ),
    ]
    if (actions.length !== results.length)
      throw Error('Incomplete simulated actions. Refresh your quote.')
    for (const [i, c] of actions.entries()) {
      const [, id, liquidity, x, y] = results[i]
      const fn = c.value.func
      const dust =
        fn === 'Compound' &&
        c.value.pkg_path === contracts.v11.realm &&
        (BigInt(x) > 0n || BigInt(y) > 0n)
      const creates = fn === 'ZapIn' || fn === 'Rebalance'
      if (
        (creates ? !id || !validID(id) : !!id) ||
        (fn === 'ZapOut' || fn === 'ZapOutMany'
          ? !!liquidity
          : !liquidity || (BigInt(liquidity) === 0n && !dust)) ||
        BigInt(x) > MAX ||
        BigInt(y) > MAX
      )
        throw Error('Invalid simulated ' + fn + ' result. Refresh your quote.')
      if (fn === 'ZapIn') single = { refundX: BigInt(x), refundY: BigInt(y) }
    }
  }
  return { direct, single }
}
export function resultIDs(output: string) {
  return [...output.matchAll(/\((\d+) uint64\)(?:\s+\("nfts:([\d,]+)" string\))?/g)].flatMap((m) =>
    m[2] ? m[2].split(',') : [m[1]],
  )
}
export function hashHex(hash: string) {
  if (/^(0x)?[0-9a-f]{64}$/i.test(hash)) return hash.replace(/^0x/i, '')
  if (!/^[A-Za-z0-9+/]{43}=$/.test(hash)) throw Error('Unknown hash format.')
  return Array.from(atob(hash), (x) => x.charCodeAt(0).toString(16).padStart(2, '0')).join('')
}
export async function receipt(n: Network, hash: string, signal: AbortSignal) {
  const hex = hashHex(hash)
  for (let i = 0; i < 5; i++) {
    if (i) await new Promise((r) => setTimeout(r, 2200))
    const res = await fetch(networks[n].rpc + '/tx?hash=0x' + hex, { signal, cache: 'no-store' })
    const tx = (await res.json()).result
    if (!tx?.tx_result) continue
    if (hashHex(tx.hash).toLowerCase() !== hex.toLowerCase()) throw Error('Receipt hash mismatch.')
    if (!tx.tx) throw Error('Missing raw transaction.')
    const bytes = Uint8Array.from(atob(tx.tx), (ch) => ch.charCodeAt(0))
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const actual = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    )
    if (actual !== hex.toLowerCase()) throw Error('Transaction content hash mismatch.')
    const base = tx.tx_result.ResponseBase
    if (base.Error) throw Error('Transaction reverted. Check the explorer for details.')
    const output = atob(base.Data || '')
    return { output, ids: resultIDs(output), height: tx.height, gas: Number(tx.tx_result.GasUsed) }
  }
  throw Error('Not indexed yet. Check the transaction in the explorer.')
}
