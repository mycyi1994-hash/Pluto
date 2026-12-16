// Read-only .app/simulate for plain MsgCall batches. Gno v1.9.0 vm.proto,
// std.proto and abci.proto. The signature slot is deliberately blank.
import { networks, type Network, type Call } from './sdk'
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
  const gas = Math.min(
    3000000000,
    Math.max(
      550000000,
      Math.ceil(calls.length * 65000000) +
        calls.filter((c) => c.value.pkg_path.endsWith('/funnel/v9')).length * 400000000,
    ),
  )
  return Uint8Array.from([
    ...msgs,
    ...field(2, [8, ...varint(gas * 2), ...field(2, Math.ceil(gas / 1000) + 'ugnot')]),
    ...field(3, []),
    ...field(4, 'Funnel • ' + n),
  ])
}
function unpack(bytes: Uint8Array) {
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
  let gas = 0
  while (i < bytes.length) {
    const k = read(),
      index = Math.floor(k / 8)
    if (k % 8 === 0) {
      const v = read()
      if (index === 3) gas = v / 2
    } else if (k % 8 === 2) {
      const len = read()
      if (i + len > bytes.length) throw Error('Incomplete simulation')
      result.set(index, bytes.slice(i, i + len))
      i += len
    } else throw Error('Unsupported simulation data')
  }
  return { result, gas }
}
export async function simulate(network: Network, calls: Call[], signal?: AbortSignal) {
  const hex = Array.from(encode(calls, network), (n) => n.toString(16).padStart(2, '0')).join('')
  const url = networks[network].rpc + '/abci_query?path=%22.app/simulate%22&data=0x' + hex
  const r = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
    cache: 'no-store',
  })
  if (!r.ok) throw Error('Simulation unavailable (' + r.status + '). Try fewer blocks.')
  const b = (await r.json()).result?.response
  if (!b?.Value || b.ResponseBase?.Error)
    throw Error(b?.ResponseBase?.Log?.slice(0, 180) || 'No simulation result.')
  const { result, gas } = unpack(Uint8Array.from(atob(b.Value), (s) => s.charCodeAt(0)))
  const tx = unpack(result.get(1) ?? new Uint8Array()).result
  const decode = (id: number) => new TextDecoder().decode(tx.get(id))
  if (tx.has(1) || !gas || !result.has(1))
    throw Error(
      decode(4).split('success:false').at(-1)?.slice(0, 320) || 'Transaction simulation failed.',
    )
  return { gas, output: decode(2) }
}
export function resultIDs(output: string) {
  return [...output.matchAll(/\((\d+) uint64\)/g)].map((m) => m[1])
}
export function hashHex(hash: string) {
  if (/^(0x)?[0-9a-f]{64}$/i.test(hash)) return hash.replace(/^0x/, '')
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
    const base = tx.tx_result.ResponseBase
    if (base.Error) throw Error('Transaction reverted. Check the explorer for details.')
    const output = atob(base.Data || '')
    return { output, ids: resultIDs(output), height: tx.height, gas: Number(tx.tx_result.GasUsed) }
  }
  throw Error('Not indexed yet. Check the transaction in the explorer.')
}
