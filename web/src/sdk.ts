import {
  allocate,
  boundaries,
  fund,
  Market,
  mintAmounts,
  net,
  quoteAt,
  ratio,
  roundUp,
  sqrtTick,
  MAX,
  Q,
} from './math'
import reference from './reference.json'
export const deployer = 'g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8'
const basePath = 'gno.land/r/' + deployer + '/funnel/'
export const contracts = {
  v9: { realm: basePath + 'v9', address: 'g1qcha9v2kvszu46qpacmhtm0sxzch00rmflq9dk' },
  v11: { realm: basePath + 'v11', address: 'g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz' },
  v10: { realm: basePath + 'v10', address: 'g1yjglx9c6xvpw4gj5fe2am5452dq4cth265xp7c' },
} as const
export type Version = keyof typeof contracts
export const { realm, address } = contracts.v11
const gn = 'gno.land/r/gnoswap/'
// Onyx v10 is an earlier release. Keep the preview read-only and never
// infer mainnet readiness from a version string on the testnet.
export const previewV10 = import.meta.env?.MODE === 'demo-v10'
export const onyxWallet = import.meta.env?.MODE === 'onyx-wallet'
export const previewV11 = import.meta.env?.MODE === 'demo-v11' || onyxWallet
const onyxVersion: Version = previewV10 ? 'v10' : 'v11'
export const tokens = ['gno.land/r/gnoland/wugnot.wugnot', gn + 'gns.GNS']
export const pool = tokens.join(':') + ':3000',
  labels = ['wugnot', 'GNS']
export const networks = {
  Mainnet: {
    rpc: 'https://rpc.gno.land',
    chain: 'gnoland-1',
    version: 'v11' as const,
    home: 'https://' + realm,
    explorer: 'https://gnoscan.io',
  },
  Onyx: {
    rpc: 'https://rpc.onyx.testnets.gno.land',
    chain: 'onyx-1',
    version: onyxVersion,
    home: 'https://onyx.testnets.gno.land/' + contracts[onyxVersion].realm.slice(9),
    explorer: 'https://onyx.gnoscan.io',
  },
}
export type Network = keyof typeof networks
// Gno uses Bech32 with the HRP "g", 20 address bytes and a six-character checksum.
export function validAddress(s: string) {
  if (s.length !== 40 || !s.startsWith('g1')) return false
  const alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]
  let check = 1
  for (const n of [3, 0, 7, ...Array.from(s.slice(2), (c) => alphabet.indexOf(c))]) {
    if (n < 0) return false
    const top = check >>> 25
    check = ((check & 0x1ffffff) << 5) ^ n
    for (let i = 0; i < generators.length; i++) if (top & (1 << i)) check ^= generators[i]
  }
  return check === 1
}
export const validID = (s: string) => /^[1-9]\d{0,19}$/.test(s) && BigInt(s) < 1n << 64n
export const poolPrice = (m: Market) => (Number(m.sqrt) / Number(Q)) ** 2
const tok = (i: number) => tokens[i].slice(0, tokens[i].lastIndexOf('.'))
const expr = (path: string, fn: string, ...args: (string | number | bigint)[]) =>
  path +
  '.' +
  fn +
  '(' +
  args.map((x) => (typeof x === 'string' ? JSON.stringify(x) : String(x))).join(',') +
  ')'
export function fields(raw: string) {
  if (raw.includes('(&') || raw.includes('error{')) throw Error('GnoSwap rejected this query.')
  return Array.from(
    raw.matchAll(/\(("([^"]*)"|-?\d+|true|false) (?:string|bool|u?int\d*|\.uverse.address)\)/g),
    (m) => m[2] ?? m[1],
  )
}
function verify(ok: unknown, msg = 'Unexpected RPC response.'): asserts ok {
  if (!ok) throw Error(msg)
}
export function parsePlan(data: string, spacing: number, input?: number, amount?: bigint): Market {
  const v = fields(data)
  verify(
    v.length === 12 &&
      v[0] === pool &&
      v[1] === tokens[0] &&
      v[2] === tokens[1] &&
      v[3] === '3000' &&
      (v[4] === 'true' || v[4] === 'false') &&
      (input == null || (input === 0) === (v[4] === 'true')) &&
      +v[7] >= -887272 &&
      +v[8] <= 887272 &&
      +v[7] % spacing === 0 &&
      +v[8] % spacing === 0 &&
      +v[7] <= +v[5] &&
      +v[5] < +v[8] &&
      BigInt(v[6]) >= sqrtTick(+v[5]) &&
      BigInt(v[6]) <= sqrtTick(+v[5] + 1) &&
      +v[9] >= 3000 &&
      +v[9] < 1000000 &&
      BigInt(v[10]) >= 0n &&
      BigInt(v[10]) <= (amount ?? MAX) &&
      BigInt(v[11]) <= MAX &&
      BigInt(v[11]) === quoteAt(BigInt(v[6]), BigInt(v[10]), v[4] === 'false', BigInt(v[9])) &&
      spacing === 60,
  )
  return {
    tick: +v[5],
    sqrt: BigInt(v[6]),
    lower: +v[7],
    upper: +v[8],
    spacing,
    fee: BigInt(v[9]),
    swap: BigInt(v[10]),
    spot: BigInt(v[11]),
  }
}
export function snapshot(network: Network, range: number) {
  const data = reference[network],
    m = parsePlan(data.plan, +fields(data.spacing)[0])
  const round = (v: number) => Math.ceil(v / m.spacing) * m.spacing
  return {
    ...m,
    when: data.when,
    lower: range
      ? -round(-m.tick - Math.floor(Math.log1p(-range / 10000) / Math.log(1.0001)))
      : -887220,
    upper: range ? round(m.tick + Math.ceil(Math.log1p(range / 10000) / Math.log(1.0001))) : 887220,
  }
}
export function readError(error: unknown) {
  if (!(error instanceof Error)) return 'Could not load chain data. Please retry.'
  if (error.name === 'TimeoutError' || error.name === 'AbortError')
    return 'The network took too long to respond. Please retry.'
  if (
    /failed to fetch|networkerror|fetch failed|load failed|network request failed/i.test(
      error.message,
    )
  )
    return 'Can’t reach the network. Check your connection and retry.'
  const message = error.message
  if (/lockStorageDeposit|storage deposit processing|storage deposit limit/i.test(message))
    return 'This address cannot cover the network storage deposit. The quote is still available.'
  if (/insufficient funds to pay for fees|insufficient.*gas/i.test(message))
    return 'This address lacks GNOT for the simulation fee. No funds moved.'
  if (/insufficient.*(coin|balance|fund)|InsufficientCoinsError/i.test(message))
    return 'This address has too little balance for the amount and network costs.'
  if (/deadline|expired/i.test(message)) return 'The quote expired. Refresh and try again.'
  if (/slippage|tick moved|price moved|minimum output/i.test(message))
    return 'The pool price moved beyond the limit. Request a fresh quote.'
  if (/out of gas/i.test(message))
    return 'This plan exceeded the simulation gas limit. Try fewer ranges.'
  if (/not (the )?owner|not approved/i.test(message))
    return 'Check NFT ownership and approval for this address.'
  if (
    /Data:|Stack Trace|github\.com|\.go:\d|std\.|abci|panic|raw transaction|log:|[{}]|\n/i.test(
      message,
    ) ||
    message.length > 175
  )
    return 'The network could not validate this request. Check the inputs and refresh.'
  return message || 'Could not load chain data. Please retry.'
}
export class Gno {
  constructor(
    public network: Network,
    public signal?: AbortSignal,
    public readonly version: Version = networks[network].version,
  ) {
    verify(
      network !== 'Mainnet' || version === networks.Mainnet.version,
      'Funnel version unavailable on mainnet.',
    )
  }
  get contract() {
    return contracts[this.version]
  }
  async query(data: string, path = 'vm/qeval') {
    const hex = Array.from(new TextEncoder().encode(data), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
    const timeout = AbortSignal.timeout(11000)
    const res = await fetch(
      networks[this.network].rpc + '/abci_query?path=%22' + path + '%22&data=0x' + hex,
      {
        cache: 'no-store',
        signal: this.signal ? AbortSignal.any([this.signal, timeout]) : timeout,
      },
    )
    verify(res.ok, 'RPC unavailable. Retry shortly.')
    const b = (await res.json()).result?.response?.ResponseBase
    verify(
      b && !b.Error && b.Data,
      /no liquidity/.test(b?.Log)
        ? 'Closed position'
        : /insufficient liquidity/.test(b?.Log)
          ? 'Insufficient liquidity'
          : 'Chain query failed. Check network and position.',
    )
    return atob(b.Data)
  }
  async values(exp: string) {
    return fields(await this.query(exp))
  }
  async market(input: number, amount: bigint, range: number) {
    verify(
      amount > 0n &&
        amount <= MAX &&
        [0, 1].includes(input) &&
        Number.isInteger(range) &&
        range >= 0 &&
        range <= 9900,
    )
    const plan = await this.query(
      expr(this.contract.realm, 'MakePlan', tokens[input], amount, tokens[1 - input], 3000, range),
    )
    return parsePlan(plan, 60, input, amount)
  }
  async blockQuote(s: Settings, m: Market) {
    const { input, amount, range, weights } = s
    verify(this.version === 'v11' && [3, 5, 9].includes(weights.length))
    const values = await this.values(
      expr(
        this.contract.realm,
        'MakeBlockPlan',
        tokens[input],
        amount,
        tokens[1 - input],
        3000,
        range,
        weights.join(','),
      ),
    )
    return checkedBlocks(values, m, s)
  }
  async dry(input: number, swap: bigint) {
    verify([0, 1].includes(input) && swap >= 0n && swap <= MAX)
    if (!swap) return 0n
    const a = tokens[input],
      b = tokens[1 - input]
    const v = await this.values(
      expr(
        gn + 'router',
        'DrySwapRoute',
        a,
        b,
        String(swap),
        'EXACT_IN',
        a + ':' + b + ':3000',
        '100',
        '0',
      ),
    )
    verify(
      v.length === 2 && BigInt(v[0]) === swap && BigInt(v[1]) > 0n && BigInt(v[1]) <= MAX,
      'Swap simulation failed or returned dust.',
    )
    return BigInt(v[1])
  }
  async liquidity() {
    return BigInt((await this.values(expr(gn + 'pool', 'GetLiquidity', pool)))[0])
  }
  async poolBalances() {
    const v = await this.values(expr(gn + 'pool', 'GetBalances', pool))
    verify(v.length === 2 && v.every((n) => /^\d+$/.test(n)))
    return v.map(BigInt)
  }
  // Only batch public, read-only pool queries. Match JSON-RPC ids, never response order.
  private async poolReads(expressions: string[]) {
    const timeout = AbortSignal.timeout(11000)
    try {
      const res = await fetch(networks[this.network].rpc + '/', {
        method: 'POST',
        signal: this.signal ? AbortSignal.any([this.signal, timeout]) : timeout,
        // The RPC accepts a JSON body as text/plain, avoiding a CORS preflight.
        body: JSON.stringify(
          expressions.map((expression, id) => ({
            jsonrpc: '2.0',
            id: String(id + 1),
            method: 'abci_query',
            params: { path: 'vm/qeval', data: btoa(expression) },
          })),
        ),
      })
      verify(res.ok)
      const batch = await res.json()
      verify(Array.isArray(batch) && batch.length === expressions.length)
      const byId = new Map<string, string[]>()
      for (const item of batch) {
        const base = item.result?.response?.ResponseBase
        verify(!item.error && base?.Data && !base.Error)
        byId.set(String(item.id), fields(atob(base.Data)))
      }
      return expressions.map((_, i) => {
        const result = byId.get(String(i + 1))
        verify(result)
        return result
      })
    } catch (error) {
      if (this.signal?.aborted || timeout.aborted) throw error
      // Some gateways only expose the GET endpoint.
      const result: string[][] = []
      for (let i = 0; i < expressions.length; i += 4)
        result.push(...(await Promise.all(expressions.slice(i, i + 4).map((q) => this.values(q)))))
      return result
    }
  }
  async depth(
    m: Pick<Market, 'tick' | 'lower' | 'upper' | 'spacing'>,
    onSnapshot?: (
      sample: (lower: number, upper: number) => { tick: number; liquidity: bigint }[],
    ) => void,
    path = pool,
  ) {
    const read = (fn: string, ...args: number[]) => expr(gn + 'pool', fn, path, ...args)
    const lo = Math.max(m.lower, m.tick - 2500),
      hi = Math.min(m.upper, m.tick + 2500)
    verify(
      (path === pool ? m.spacing === 60 : [1, 10, 60, 200].includes(m.spacing)) &&
        lo <= m.tick &&
        m.tick < hi &&
        hi - lo <= m.spacing * 84,
    )
    const [current, ticks] = await this.poolReads([
      read('GetLiquidity'),
      read('GetInitializedTicksInRange', lo, hi),
    ])
    verify(current.length === 1 && /^\d+$/.test(current[0]))
    verify(
      ticks.length <= Math.floor((hi - lo) / m.spacing) + 1 &&
        new Set(ticks.map(Number)).size === ticks.length &&
        ticks.every((t) => /^-?\d+$/.test(t) && +t >= lo && +t <= hi && +t % m.spacing === 0),
    )
    const active = BigInt(current[0])
    // The 5,000-tick cap and spacing bound this to at most three independent batches.
    const batches = []
    for (let i = 0; i < ticks.length; i += 32)
      batches.push(
        this.poolReads(ticks.slice(i, i + 32).map((t) => read('GetTickLiquidityNet', +t))),
      )
    const changes = (await Promise.all(batches)).flat().map((v, i) => {
      verify(v.length === 1 && /^-?\d+$/.test(v[0]))
      return { tick: +ticks[i], delta: BigInt(v[0]) }
    })
    // Validate every level, including ticks between bars on the widest chart.
    changes.sort((a, b) => a.tick - b.tick)
    let liquidity = active
    for (const c of changes) if (c.tick > lo && c.tick <= m.tick) liquidity -= c.delta
    const levels = [{ tick: lo, liquidity }]
    for (const c of changes) {
      if (c.tick === lo) continue
      liquidity += c.delta
      levels.push({ tick: c.tick, liquidity })
    }
    verify(levels.every((level) => level.liquidity >= 0n))
    // Recompute narrower charts from exact tick changes, never interpolated bars.
    const sample = (lower: number, upper: number) => {
      verify(lo <= lower && lower <= m.tick && m.tick < upper && upper <= hi)
      const spot = Math.max(1, Math.min(53, Math.round((54 * (m.tick - lower)) / (upper - lower))))
      let level = 0
      return Array.from({ length: 55 }, (_, i) => {
        const tick = i === spot ? m.tick : lower + Math.floor(((upper - lower) * i) / 54)
        while (level + 1 < levels.length && levels[level + 1].tick <= tick) level++
        return { tick, liquidity: levels[level].liquidity }
      })
    }
    const data = sample(lo, hi)
    onSnapshot?.(sample)
    return data
  }
  async wallet(owner: string) {
    verify(validAddress(owner), 'Invalid Gno address.')
    const read = async (i: number, fn: string, ...args: string[]) =>
      BigInt((await this.values(expr(tok(i), fn, owner, ...args)))[0])
    const { address } = this.contract
    const [native, x, y, a, b, ids, spender, previous] = await Promise.all([
      this.query('', 'bank/balances/' + owner),
      read(0, 'BalanceOf'),
      read(1, 'BalanceOf'),
      read(0, 'Allowance', address),
      read(1, 'Allowance', address),
      this.values(expr(this.contract.realm, 'PositionsOf', owner)),
      this.values(expr(this.contract.realm, 'Address')),
      this.version !== 'v9' ? this.values(expr(contracts.v9.realm, 'PositionsOf', owner)) : [],
    ])
    verify(spender[0] === address, 'Unexpected Funnel address.')
    return {
      network: this.network,
      version: this.version,
      owner,
      native: BigInt(native.match(/(\d+)ugnot/)?.[1] ?? 0),
      balance: [x, y],
      allow: [a, b],
      ids: [...new Set([...previous, ...ids].filter(validID))].reverse(),
    }
  }
  async position(id: string) {
    verify(validID(id), 'Enter a positive position ID.')
    // Removed ticks can make the fee query fail first on a closed NFT.
    const v = await this.values(expr(this.contract.realm, 'MakeCompoundPlan', BigInt(id)))
    verify(
      v.length === 14 && v[3] === pool && v[0] === id && ['true', 'false'].includes(v[2]),
      'Only active wugnot / GNS 0.30% positions are supported here.',
    )
    const [fees, amounts] = await Promise.all([
      this.values(expr(gn + 'position', 'GetUnclaimedFee', BigInt(id))),
      this.values(expr(gn + 'position', 'GetPositionTokenBalances', BigInt(id))),
    ])
    return {
      network: this.network,
      version: this.version,
      id,
      owner: v[1],
      approved: v[2] === 'true',
      lo: +v[7],
      hi: +v[8],
      tick: +v[10],
      price: (Number(v[11]) / 2 ** 96) ** 2,
      liquidity: BigInt(v[12]),
      x: BigInt(amounts[0]),
      y: BigInt(amounts[1]),
      f0: BigInt(fees[0]),
      f1: BigInt(fees[1]),
    }
  }
  async transition(id: string, action: 'ZapOut' | 'Rebalance', param: number) {
    verify(validID(id))
    const exit = action === 'ZapOut'
    verify(Number.isInteger(param) && (exit ? [0, 1].includes(param) : param >= 0 && param <= 9900))
    const v = await this.values(
      expr(
        this.contract.realm,
        exit ? 'MakeExitPlan' : 'MakeRebalancePlan',
        BigInt(id),
        exit ? tokens[param] : param,
      ),
    )
    verify(
      v.length === (exit ? 20 : 21) &&
        v[0] === id &&
        v[exit ? 2 : 3] === pool &&
        (!exit || v[12] === tokens[param]),
    )
    const input = v[exit ? 15 : 19] === 'true' ? 0 : 1
    const sold = BigInt(v[exit ? 14 : 18]),
      received = await this.dry(input, sold)
    return {
      tick: +v[exit ? 8 : 10],
      sold,
      input,
      received,
      total: exit ? BigInt(v[18]) - BigInt(v[17]) + received : 0n,
      lo: +v[exit ? 6 : 15],
      hi: +v[exit ? 7 : 16],
    }
  }
}
export type Holding = Awaited<ReturnType<Gno['position']>>
export type Account = Awaited<ReturnType<Gno['wallet']>>
export type Settings = {
  amount: bigint
  input: number
  range: number
  slip: number
  weights: number[]
}
// Reconcile every range against our independent integer split. Never trust
// RPC-supplied tick edges, deposit amounts, asset keys or a stale price.
export function checkedBlocks(v: string[], m: Market, s: Settings) {
  const { weights, amount, input } = s
  const rows = allocate(m, weights, amount, !!input)
  const edges = boundaries(m.lower, m.upper, m.spacing, weights.length)
  verify(
    v.length === 5 + 4 * weights.length && v[0] === pool && v[1] === String(m.tick),
    'Stale block quote. Refresh.',
  )
  let swap = 0n
  for (let i = 0; i < weights.length; i++) {
    const [lo, hi, budget, sold] = v.slice(2 + 4 * i, 6 + 4 * i)
    const row = rows.find((r) => r.index === i)
    verify(
      lo === String(edges[i]) &&
        hi === String(edges[i + 1]) &&
        budget === String(row?.amount ?? 0n) &&
        /^\d+$/.test(sold) &&
        BigInt(sold) <= BigInt(budget),
      'Block budget mismatch.',
    )
    if (row) {
      row.swap = BigInt(sold)
      row.out = quoteAt(m.sqrt, row.swap, !!input, m.fee)
      if (input) row.y = row.amount - row.swap
      else row.x = row.amount - row.swap
      swap += row.swap
    }
  }
  const [total, spot, output] = v.slice(-3).map(BigInt)
  verify(
    total === swap &&
      spot === quoteAt(m.sqrt, swap, !!input, m.fee) &&
      output >= 0n &&
      output <= MAX &&
      (swap === 0n) === (output === 0n),
    'Invalid block quote.',
  )
  let sold = 0n,
    paid = 0n
  for (const row of rows) {
    sold += row.swap
    const end = swap ? (output * sold) / swap : 0n
    if (input) row.x = end - paid
    else row.y = end - paid
    paid = end
  }
  return { rows, swap, received: output }
}

export const minRangeBudget = 100n
export async function estimate(api: Gno, s: Settings) {
  // Do not let UI edits during asynchronous reads change a reviewed quote.
  s = { ...s, weights: [...s.weights] }
  const at = Date.now(),
    { amount, input, range, slip, weights } = s
  verify(
    Number.isInteger(slip) && slip >= 1 && slip <= 500,
    'Slippage must be between 0.01% and 5%.',
  )
  const m = await api.market(input, amount, range)
  const native = weights.length > 1 && api.version === 'v11'
  const direct = weights.length > 1 && !native
  const plan = native ? await api.blockQuote(s, m) : undefined
  let rows = plan?.rows ?? allocate(m, weights, amount, !!input)
  verify(
    rows.every((r) => r.amount >= minRangeBudget),
    'Increase the deposit or remove tiny blocks.',
  )
  let swap = plan?.swap ?? (direct ? rows.reduce((n, r) => n + r.swap, 0n) : m.swap)
  if (weights.length === 1) rows[0].swap = swap
  // Solve for the post-swap mix using active liquidity. If a tick is
  // crossed this is approximate, so the exact batch must pass ABCI simulation.
  const L = swap ? await api.liquidity() : 0n
  let projected = m.sqrt
  if (swap) {
    verify(L > 0n, 'No active liquidity.')
    // A fixed number of iterations can oscillate when trading near a band boundary.
    // As we sell more, the target swap at the projected price decreases.
    let lo = 0n,
      hi = amount
    while (true) {
      const afterPoolFee = (swap * 997n) / 1000n
      projected = input
        ? m.sqrt + (afterPoolFee * Q) / L
        : roundUp(L * m.sqrt * Q, L * Q + afterPoolFee * m.sqrt)
      if (!direct) break
      const leg = allocate({ ...m, sqrt: projected }, weights, amount, !!input)
      const raw = leg.reduce((n, r) => n + r.swap, 0n)
      // Express target reserves at projected price, with minimum router output
      // valued at the average execution price (geometric mean within one tick).
      const value = raw * (input ? m.sqrt : projected) * 10000n
      const keep = (amount - raw) * (input ? projected : m.sqrt) * BigInt(10000 - slip)
      const next = (amount * value) / (value + keep)
      rows = leg
      if (next === swap || lo === hi) break
      if (next > swap) lo = swap + 1n
      else hi = swap
      swap = (lo + hi) / 2n
    }
  }
  const received = plan?.received ?? (await api.dry(input, swap))
  const spot = quoteAt(m.sqrt, swap, !!input, m.fee)
  const impact = spot ? Math.max(0, (1 - ratio(received, spot)) * 100) : 0
  const minimum = net(direct ? received : quoteAt(sqrtTick(m.tick), swap, !!input, m.fee), slip)
  verify(
    (!swap || minimum > 0n) && received >= minimum,
    'Quote outside tolerance or too small. Reduce size or refresh.',
  )
  const funded = plan?.rows ?? fund(rows, !!input, direct ? minimum : received)
  const keep = amount - swap
  const keepSum = rows.reduce((n, r) => n + r.amount - r.swap, 0n)
  let left = keep
  const last = rows.findLastIndex((r) => r.amount > r.swap)
  funded.forEach((r, i) => {
    const n = i === last ? left : keepSum ? ((r.amount - r.swap) * keep) / keepSum : 0n
    if (input) r.y = n
    else r.x = n
    left -= n
    verify(r.x + r.y > 0n, 'Block amount too small.')
  })
  verify(
    left === 0n && swap <= amount && (!swap || (spot > 0n && received * 100n > spot * 95n)),
    'Trade exceeds the price impact limit.',
  )
  const report = funded.map((r) => {
    const { liq, refundX, refundY } = mintAmounts(r, projected)
    return {
      liq: Number(liq),
      refundX: Number(refundX),
      refundY: Number(refundY),
    }
  })
  return {
    network: api.network,
    version: api.version,
    at,
    m,
    s,
    swap,
    received,
    minimum,
    impact,
    rows: funded,
    report,
    direct,
    gas: native
      ? 0.35 + 0.065 * rows.length
      : direct
        ? api.network === 'Mainnet'
          ? 0.205 + 0.045 * funded.length
          : 0.18 + 0.04 * funded.length
        : 0.33,
  }
}
export type Quote = Awaited<ReturnType<typeof estimate>>
export type Call = {
  type: '/vm.m_call'
  value: { caller: string; send: string; pkg_path: string; func: string; args: string[] }
}
function call(
  caller: string,
  pkg_path: string,
  func: string,
  args: (bigint | string | number)[],
  send = '',
): Call {
  verify(validAddress(caller), 'Invalid wallet.')
  return { type: '/vm.m_call', value: { caller, send, pkg_path, func, args: args.map(String) } }
}
export const ttl = 120000
export function deadline(at: number, now = Date.now()) {
  verify(at <= now && now - at < ttl, 'Quote expired. Refresh before signing.')
  return Math.floor((at + ttl) / 1000)
}
function prepare(wallet: Account, input: number, amount: bigint, direct: boolean) {
  const list: Call[] = []
  const need = amount - wallet.balance[input]
  if (need > 0n) {
    verify(input === 0, 'Insufficient GNS balance.')
    verify(need >= 1000n, 'Minimum wrap is 0.001 GNOT. Adjust the amount or pre-wrap.')
    verify(!input && wallet.native > need, 'Insufficient balance. Keep native GNOT for gas.')
    list.push(call(wallet.owner, tok(0), 'Deposit', [], need + 'ugnot'))
  }
  if (!direct && wallet.allow[input] < amount)
    list.push(
      call(wallet.owner, tok(input), 'Approve', [contracts[wallet.version].address, amount]),
    )
  return list
}
// Addresses derived by Gno's DerivePkgCryptoAddr for the canonical pool and router.
const POOL = 'g1dexaf6aqkkyr9yfy9d5up69lsn7ra80af34g5v',
  ROUTER = 'g1vc883gshu5z7ytk5cdynhc8c2dh67pdp4cszkp'
export function depositCalls(q: Quote, w: Account) {
  const { amount, input, range, slip } = q.s,
    who = w.owner,
    end = deadline(q.at)
  verify(
    q.version === w.version && q.network === w.network,
    'Network or realm changed. Refresh the quote.',
  )
  const list = prepare(w, input, amount, q.direct)
  const a = tokens[input],
    b = tokens[1 - input]
  if (q.version === 'v11' && q.s.weights.length > 1) {
    verify(
      !q.direct &&
        [3, 5, 9].includes(q.s.weights.length) &&
        q.s.weights.every((n) => Number.isInteger(n) && n >= 0 && n <= 100),
    )
    return [
      ...list,
      call(who, contracts.v11.realm, 'ZapInBlocks', [
        a,
        amount,
        b,
        3000,
        range,
        q.s.weights.join(','),
        q.m.tick,
        slip,
        end,
      ]),
    ]
  }
  if (!q.direct)
    return [
      ...list,
      call(who, contracts[w.version].realm, 'ZapIn', [
        a,
        amount,
        b,
        3000,
        range,
        q.m.tick,
        slip,
        end,
      ]),
    ]
  const approve = (i: number, to: string, n: bigint) => call(who, tok(i), 'Approve', [to, n])
  const x = q.rows.reduce((s, r) => s + r.x, 0n),
    y = q.rows.reduce((s, r) => s + r.y, 0n)
  verify((input ? y : x) + q.swap === amount && (input ? x : y) === q.minimum, 'Budget mismatch.')
  if (q.swap)
    list.push(
      approve(input, ROUTER, q.swap),
      call(who, gn + 'router', 'ExactInSwapRoute', [
        a,
        b,
        q.swap,
        a + ':' + b + ':3000',
        100,
        q.minimum,
        end,
        '',
      ]),
      approve(input, ROUTER, 0n),
    )
  if (x) list.push(approve(0, POOL, x))
  if (y) list.push(approve(1, POOL, y))
  for (const r of q.rows) {
    const minX = net(r.x, slip),
      minY = net(r.y, slip)
    verify(minX + minY > 0n, 'Block below mint minimum.')
    list.push(
      call(who, gn + 'position', 'Mint', [
        ...tokens,
        3000,
        r.lo,
        r.hi,
        r.x,
        r.y,
        minX,
        minY,
        end,
        who,
        '',
      ]),
    )
  }
  if (x) list.push(approve(0, POOL, 0n))
  if (y) list.push(approve(1, POOL, 0n))
  return list
}
export type Action = 'ZapOut' | 'Rebalance' | 'Compound' | 'AddTo'
export function manageCalls(p: Holding, w: Account, action: Action, s: Settings, at: number) {
  const { amount, input, range, slip } = s,
    who = w.owner
  verify(
    p.version === w.version && p.network === w.network,
    'Network or realm changed. Reload this position.',
  )
  const { realm, address } = contracts[w.version]
  verify(p.owner === who, 'Only the NFT owner can manage this position.')
  verify(
    validID(p.id) &&
      Number.isInteger(slip) &&
      slip >= 1 &&
      slip <= 500 &&
      [0, 1].includes(input) &&
      Number.isInteger(range) &&
      range >= 0 &&
      range <= 9900,
  )
  verify(action !== 'Compound' || p.f0 + p.f1 > 0n, 'No claimable fees.')
  verify(action !== 'AddTo' || (amount > 0n && amount <= MAX), 'Enter a valid amount.')
  const list = action === 'AddTo' ? prepare(w, input, amount, false) : []
  if (!p.approved) list.push(call(who, gn + 'gnft', 'Approve', [address, p.id]))
  const extra =
    action === 'ZapOut'
      ? [tokens[input]]
      : action === 'Rebalance'
        ? [range]
        : action === 'AddTo'
          ? [tokens[input], amount]
          : []
  return [...list, call(who, realm, action, [p.id, ...extra, p.tick, slip, deadline(at)])]
}
export function exitManyCalls(
  positions: Holding[],
  w: Account,
  input: number,
  slip: number,
  at: number,
) {
  const ids = positions.map((p) => p.id)
  verify(
    w.version === 'v11' &&
      ids.length >= 2 &&
      ids.length <= 9 &&
      new Set(ids).size === ids.length &&
      positions.every((p) => p.tick === positions[0].tick),
    'Select 2 to 9 distinct positions at the same price.',
  )
  const approvals = positions.flatMap((p) =>
    manageCalls(p, w, 'ZapOut', { input, slip, range: 0, amount: 0n, weights: [100] }, at).slice(
      0,
      -1,
    ),
  )
  return [
    ...approvals,
    call(w.owner, contracts.v11.realm, 'ZapOutMany', [
      ids.join(','),
      tokens[input],
      positions[0].tick,
      slip,
      deadline(at),
    ]),
  ]
}

type TxStatus = { code?: number; error?: unknown; ResponseBase?: { Error?: unknown } }
type Reply = {
  status: string
  message?: string
  type?: string
  data?: {
    address?: string
    chainId?: string
    hash?: string
    deliverTx?: TxStatus
    checkTx?: TxStatus
  }
}
export interface Adena {
  AddEstablish: (name: string) => Promise<Reply>
  GetNetwork: () => Promise<Reply>
  GetAccount: () => Promise<Reply>
  DoContract: (tx: { messages: Call[]; memo: string }) => Promise<Reply>
}
declare global {
  interface Window {
    adena?: Adena
  }
}
export async function identity(a: Adena, n: Network) {
  const [acc, chain] = await Promise.all([a.GetAccount(), a.GetNetwork()])
  verify(
    chain.status === 'success' && chain.data?.chainId === networks[n].chain,
    'Switch Adena to ' + n + ' and retry.',
  )
  const who = acc.data?.address
  verify(who && validAddress(who) && acc.status === 'success', 'Unlock Adena and reconnect.')
  return who
}
export async function sign(a: Adena, n: Network, calls: Call[], at: number, signal?: AbortSignal) {
  verify(!onyxWallet || n === 'Onyx', 'Testnet build cannot sign mainnet transactions.')
  verify(
    calls.every(
      (c) =>
        !c.value.pkg_path.startsWith(basePath) ||
        c.value.pkg_path === contracts[networks[n].version].realm,
    ),
    'Unexpected deployment.',
  )
  const who = await identity(a, n)
  signal?.throwIfAborted()
  deadline(at)
  verify(
    calls.length && calls.every((m) => m.value.caller === who),
    'Account changed. Reconnect and review.',
  )
  const r = await a.DoContract({ messages: calls, memo: 'Funnel • ' + n })
  const tx = r.data
  verify(
    r.status === 'success' &&
      tx?.hash &&
      !tx.checkTx?.code &&
      !tx.checkTx?.error &&
      !tx.checkTx?.ResponseBase?.Error &&
      !tx.deliverTx?.code &&
      !tx.deliverTx?.error &&
      !tx.deliverTx?.ResponseBase?.Error,
    r.message || 'Transaction not confirmed. Check Adena.',
  )
  return tx.hash
}
