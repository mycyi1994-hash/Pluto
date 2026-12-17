import { demoBuild } from './build'
import { decodeStrategy } from './strategyData'
import { clearDepth } from './depthData'
import { Pools } from './Pools'
import { Proof } from './Proof'
import { reconcile, requiredNative } from './review'
import { simulate, receipt as fetchReceipt, resultIDs } from './simulate'
import { Activity, useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ShieldCheck,
  RefreshCw,
  Wallet,
  X,
  Plus,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import './style.css'
import './portfolio.css'
import {
  Account,
  Action,
  Call,
  deployer,
  Gno,
  Holding,
  identity,
  labels,
  manageCalls,
  Network,
  networks,
  Quote,
  sign,
  ttl,
  validAddress,
  validID,
} from './sdk'
import { Amount, Metric, num, Pair, Range, Shared, short, Slippage, Studio, useRead } from './Studio'
import { fmt, price, units } from './math'
export type Review = {
  title: string
  at: number
  calls: Call[]
  detail: string
  gas: number
  quote?: Quote
  previous?: Holding
  readOnly?: boolean
}
const actions: Record<Action, string> = {
  Rebalance: 'Rebalance',
  Compound: 'Compound',
  AddTo: 'Add funds',
  ZapOut: 'Zap out',
}
function Waves() {
  const paths = useMemo(
    () =>
      Array.from({ length: 52 }, (_, i) => {
        const t = i / 51
        return (
          <path
            key={i}
            d={`M-50 ${26 + 530 * t} C ${420 - 400 * t} ${100 - 195 * t} ${-250 + 640 * t} ${670 + 280 * t} 610 ${455 - 370 * t} S 1030 ${-15 + 740 * t} 1225 ${360 + 170 * t} S 1390 ${10 + 440 * t} 1500 ${-160 + 780 * t}`}
          />
        )
      }),
    [],
  )
  return (
    <svg id="waves" viewBox="0 0 1440 800" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="lime">
          <stop stopColor="#85a600" />
          <stop offset=".14" stopColor="#c1f927" />
          <stop offset=".48" stopColor="#334400" />
          <stop offset=".87" stopColor="#c1f927" />
          <stop offset="1" stopColor="#647d00" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#lime)" strokeWidth=".85">
        {paths}
      </g>
    </svg>
  )
}
function Dialog({
  title,
  onClose,
  children,
  locked = false,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  locked?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    return () => ref.current?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) onClose()
      }}
    >
      <div className="row">
        <h2 id="dialog-title">{title}</h2>
        <button disabled={locked} className="icon" aria-label="Close" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
function WalletDialog({
  network,
  connected,
  close,
  choose,
}: {
  network: Network
  connected: string
  close: () => void
  choose: (a: string, isWallet: boolean) => void
}) {
  const [err, set] = useState(''),
    [address, enter] = useState(''),
    [busy, wait] = useState(false)
  const connect = async () => {
    if (demoBuild) return
    wait(true)
    set('')
    try {
      const a = window.adena
      if (!a)
        throw Error('Adena was not detected. Install the extension or view a public address below.')
      const r = await a.AddEstablish('Funnel')
      if (
        r.status !== 'success' &&
        r.type !== 'ALREADY_CONNECTED' &&
        !r.message?.toLowerCase().includes('already')
      )
        throw Error(r.message || 'Connection declined.')
      choose(await identity(a, network), true)
    } catch (e) {
      set((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <Dialog title="Wallet" onClose={close} locked={busy}>
      {connected && (
        <>
          <p className="mono">{connected}</p>
          <button className="outline" onClick={() => choose('', false)}>
            Disconnect locally
          </button>
        </>
      )}
      {!demoBuild && (
        <>
          <p>Use Adena on {network}. Your wallet will ask you to approve each transaction.</p>
          <button className="primary" disabled={busy} onClick={connect}>
            <Wallet size={18} />
            {busy ? 'Waiting for Adena…' : 'Connect Adena'}
          </button>
          {err && (
            <p role="alert" className="warning">
              {err}
            </p>
          )}
        </>
      )}
      <p>
        {demoBuild
          ? 'View positions for a public address. This demo cannot sign or send transactions.'
          : 'Or inspect positions without signing.'}
      </p>
      <input
        className="text"
        aria-label="Public address"
        placeholder="g1…"
        value={address}
        onChange={(e) => enter(e.target.value.trim())}
      />
      <button
        className="outline"
        disabled={!validAddress(address)}
        onClick={() => choose(address, false)}
      >
        View address
      </button>
      <button className="link example" onClick={() => choose(deployer, false)}>
        Explore the deployment wallet <ArrowRight size={14} />
      </button>
    </Dialog>
  )
}
function ReviewDialog({
  native,
  r,
  n,
  close,
  done,
}: {
  r: Review
  native?: bigint
  n: Network
  close: () => void
  done: (hash: string) => void
}) {
  const [busy, wait] = useState(false),
    [err, set] = useState(''),
    [now, tick] = useState(Date.now()),
    [accepted, accept] = useState(false)
  const { data: simulation, error: simulationError } = useRead(
    (signal) => simulate(n, r.calls, signal),
    n + r.at,
  )
  const remaining = Math.floor((ttl - now + r.at) / 1000)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  const q = r.quote
  const refund = simulation && q ? reconcile(q, simulation) : undefined
  const verified = !!simulation && (!q || !!refund)
  const required = simulation
    ? requiredNative(
        r.calls.map((c) => c.value.send),
        simulation.gas,
      )
    : null
  const enough = required !== null && native !== undefined && native >= required
  const submit = async () => {
    if (demoBuild || r.readOnly || !enough || !verified || !accepted || remaining <= 0 || busy) return
    if (!window.adena) {
      set('Reconnect your wallet.')
      return
    }
    wait(true)
    try {
      done(await sign(window.adena, n, r.calls, r.at))
    } catch (e) {
      set((e as Error).message)
      wait(false)
    }
  }
  return (
    <Dialog title={r.title} onClose={close} locked={busy}>
      <p>{r.detail}</p>
      <Metric name="Network">{n}</Metric>
      <Metric name="From">{short(r.calls[0].value.caller)}</Metric>
      {q && (
        <>
          <Metric name="Swap input">
            {fmt(q.swap)} {labels[q.s.input]}
          </Metric>
          <Metric name="Estimated output">
            {fmt(q.received)} {labels[1 - q.s.input]}
          </Metric>
          <Metric name={q.direct ? 'Minimum swap output' : 'Est. minimum at quoted tick'}>
            {fmt(q.minimum)} {labels[1 - q.s.input]}
          </Metric>
          <Metric name="Price impact">{num(q.impact, 3)}%</Metric>
          {refund && (
            <Metric name="Simulated unused · wugnot / GNS">
              {fmt(refund.refundX)} / {fmt(refund.refundY)}
            </Metric>
          )}
          <details>
            <summary>Mint budgets &amp; estimated liquidity</summary>
            {q.rows.map((b, i) => (
              <p key={i}>
                {b.lo} → {b.hi} · {fmt(b.x)} wugnot + {fmt(b.y)} GNS · L ≈ {num(q.report[i].liq)}
              </p>
            ))}
          </details>
        </>
      )}
      <Metric name="Gas cost at minimum rate">
        ≈ {num(simulation ? simulation.gas / 1e9 : r.gas, 4)} GNOT
      </Metric>
      <small>
        {demoBuild ? 'Reference fee only.' : 'Adena sets the final fee.'} Storage deposits may be extra.
      </small>
      {simulation && !enough && (
        <p role="alert" className="warning">
          {required === null || native === undefined
            ? 'Native balance or fee unavailable. Refresh before signing.'
            : 'At least ' +
              fmt(required) +
              ' GNOT needed for the wrap and reference fee. Balance ' +
              fmt(native) +
              ' GNOT.'}
        </p>
      )}
      {simulation && !verified ? (
        <p role="alert" className="warning">
          Mint count or token totals do not match this plan. Close and refresh.
        </p>
      ) : simulation ? (
        <>
          <p role="status" className="good">
            <Check size={16} /> {num(simulation.gas)} gas · Simulation passed
          </p>
          <details>
            <summary>
              Simulated execution{' '}
              {resultIDs(simulation.output).length > 0
                ? '· ' + resultIDs(simulation.output).length + ' new NFTs'
                : ''}
            </summary>
            <pre>{simulation.output.trim().replace(/\n{2,}/g, '\n')}</pre>
          </details>
        </>
      ) : (
        <p role={simulationError ? 'alert' : 'status'} className={simulationError ? 'warning' : ''}>
          {simulationError || 'Simulating all calls on ' + n + '…'}
        </p>
      )}
      <Metric name="Expires in">{Math.max(0, remaining)}s</Metric>
      <details>
        <summary>Review all {r.calls.length} calls</summary>
        {r.calls.map(({ value: v }, i) => (
          <div key={i} className="call">
            <b>
              {i + 1}. {v.func} {v.send}
            </b>
            <p>{v.pkg_path}</p>
            <code>{v.args.join(' · ')}</code>
          </div>
        ))}
      </details>
      {r.calls.some((c) => c.value.func === 'Deposit') && (
        <p className="warning">
          Wrap {r.calls.find((c) => c.value.func === 'Deposit')?.value.send} from your native balance
          before supplying liquidity.
        </p>
      )}
      {!demoBuild && r.calls.some((c) => c.value.func === 'Approve') && (
        <p>Includes token or NFT approvals. Check every spender and limit in Adena.</p>
      )}
      {!demoBuild && q?.direct && (
        <p className="warning">
          Experimental GnoSwap batch. Multiple NFTs are minted directly to you, outside the v9 index.
          Existing pool and router allowances used here are reset to zero. Save the NFT IDs from the
          receipt. {!demoBuild && 'Check the wallet simulation and gas limit.'}
        </p>
      )}
      {demoBuild || r.readOnly ? (
        <p className="good">Read-only simulation · No signature or transfer</p>
      ) : (
        <>
          <label className="confirm">
            <input type="checkbox" checked={accepted} onChange={(e) => accept(e.target.checked)} />I
            understand the unaudited contract and liquidity risks
            {n === 'Mainnet' ? ' and that this uses real funds' : ''}.
          </label>
          {err && (
            <p className="warning" role="alert">
              {err}
            </p>
          )}
          <button
            className="primary"
            disabled={!verified || !enough || !accepted || busy || remaining <= 0 || !!err}
            onClick={submit}
          >
            {busy
              ? 'Waiting for Adena…'
              : remaining <= 0
                ? 'Expired · close to refresh'
                : 'Review in Adena'}{' '}
            <ArrowUpRight size={18} />
          </button>
        </>
      )}
    </Dialog>
  )
}
function PositionCard({
  id,
  props,
  start,
  report,
  remove,
}: {
  id: string
  props: Shared
  start: boolean
  report: (p: Holding) => void
  remove: () => void
}) {
  const { network, epoch, wallet, connect, review, slip, setSlip } = props
  const [expanded, expand] = useState(start)
  const [action, setAction] = useState<Action>(start ? 'ZapOut' : 'Rebalance'),
    [range, setRange] = useState(500),
    [input, setInput] = useState(0),
    [value, setValue] = useState('1'),
    [err, setErr] = useState('')
  const key = [id, network, epoch].join('/')
  const { data: p, error } = useRead((sig) => new Gno(network, sig).position(id), key)
  useEffect(() => {
    if (p) report(p)
  }, [p, report])
  const param = action === 'ZapOut' ? input : range
  const t = useRead(
    (sig) => new Gno(network, sig).transition(id, action as 'ZapOut' | 'Rebalance', param),
    [key, action, param].join('/'),
    200,
    expanded && !!p && (action === 'ZapOut' || action === 'Rebalance'),
  )
  const actionScope = [key, action, range, input, value, slip, expanded].join('/')
  const activeScope = useRef(actionScope)
  activeScope.current = actionScope
  useEffect(() => {
    activeScope.current = actionScope
    return () => {
      activeScope.current = ''
    }
  }, [actionScope])
  if (!p)
    return (
      <div className="row card compact">
        #{id} · {error || 'Checking position…'}
        <button onClick={remove} className="icon" aria-label={'Hide position #' + id}>
          <X size={16} />
        </button>
      </div>
    )
  const active = p.lo <= p.tick && p.tick < p.hi,
    fees = (Number(p.f0) + Number(p.f1) / p.price) / 1e6
  const gas = { ZapOut: 0.26, Compound: 0.25, AddTo: 0.3, Rebalance: 0.35 }[action]
  const ready = async () => {
    if (!wallet) return connect()
    setErr('')
    try {
      const at = Date.now(),
        api = new Gno(network),
        s = { input, amount: units(value), slip, range, weights: [100] }
      const [fresh, w, tx] = await Promise.all([
        api.position(id),
        api.wallet(wallet.owner),
        action === 'ZapOut' || action === 'Rebalance' ? api.transition(id, action, param) : undefined,
      ])
      if (activeScope.current !== actionScope) return
      if (fresh.tick !== p.tick || (tx && tx.tick !== fresh.tick))
        throw Error('Price moved. Refresh positions and review again.')
      const summary = tx
        ? (action === 'ZapOut'
            ? 'Est. principal payout ' + fmt(tx.total) + ' ' + labels[input]
            : 'New ticks ' + tx.lo + ' → ' + tx.hi) +
          ' · Swap ' +
          fmt(tx.sold) +
          ' ' +
          labels[tx.input] +
          ' for ≈ ' +
          fmt(tx.received) +
          ' ' +
          labels[1 - tx.input]
        : action === 'AddTo'
          ? value + ' ' + labels[input]
          : 'Fees ' + fmt(fresh.f0) + ' wugnot + ' + fmt(fresh.f1) + ' GNS'
      review({
        title: actions[action] + ' #' + id,
        previous: fresh,
        at,
        gas,
        detail: summary + ' · ' + slip / 100 + '% slippage',
        calls: manageCalls(fresh, w, action, s, at),
      })
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const renderBand = (lo: number, hi: number) => {
    const from = Math.min(p.lo, p.tick - 100, lo),
      to = Math.max(p.hi, p.tick + 100, hi)
    return (
      <div className="health">
        <div className="row">
          <small>{num(price(lo))}</small>
          <small>Spot {num(p.price)}</small>
          <small>{num(price(hi))}</small>
        </div>
        <div>
          <span
            style={{
              left: (100 * (lo - from)) / (to - from) + '%',
              width: (100 * (hi - lo)) / (to - from) + '%',
            }}
          />
          <i style={{ left: (100 * (p.tick - from)) / (to - from) + '%' }} />
        </div>
      </div>
    )
  }
  const principal = (Number(p.x) * p.price + Number(p.y)) / 1e6
  const tokenShare = principal ? (100 * Number(p.x) * p.price) / 1e6 / principal : 0
  return (
    <section className="card position">
      <div className="position-title">
        <Pair />
        <h3>Position #{id}</h3>
        <span className={active ? 'range-status' : 'range-status outside'}>
          {active ? 'In range' : 'Out of range'}
        </span>
        <div className="position-controls">
          <button
            className="outline"
            aria-expanded={expanded}
            aria-controls={'manage-' + id}
            onClick={() => expand(!expanded)}
          >
            Manage <ChevronDown size={16} />
          </button>
          <button className="icon" aria-label={'Hide position #' + id} onClick={remove}>
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="position-overview">
        <div className="position-funds">
          <div>
            <span>Principal</span>
            <strong>
              ≈ {num(principal, 5)} <small>GNS</small>
            </strong>
            <small>
              {fmt(p.x)} wugnot + {fmt(p.y)} GNS
            </small>
          </div>
          <div>
            <span>Unclaimed fees</span>
            <strong>
              ≈ {num(fees * p.price, 6)} <small>GNS</small>
            </strong>
            <small>
              {fmt(p.f0)} wugnot + {fmt(p.f1)} GNS
            </small>
          </div>
        </div>
        <div className="position-range">
          <div className="row wrap">
            <span>Price range</span>
            <small>GNS per wugnot</small>
          </div>
          {renderBand(p.lo, p.hi)}
          <div className="row">
            <small>{num((price(p.lo) / p.price - 1) * 100, 2)}%</small>
            <small>vs spot</small>
            <small>{num((price(p.hi) / p.price - 1) * 100, 2)}%</small>
          </div>
        </div>
      </div>
      <div className="row wrap position-foot">
        <small>Owner {short(p.owner)}</small>
        <div className="asset-share">
          <small>{num(tokenShare, 1)}% wugnot</small>
          <span aria-hidden>
            <i style={{ width: tokenShare + '%' }} />
          </span>
          <small>{num(100 - tokenShare, 1)}% GNS</small>
        </div>
      </div>
      <div className="manage-panel" id={'manage-' + id} hidden={!expanded}>
        {expanded && (
          <>
            <div className="seg actions">
              {(Object.keys(actions) as Action[]).map((a) => (
                <button
                  key={a}
                  aria-pressed={action === a}
                  onClick={() => {
                    setErr('')
                    setAction(a)
                  }}
                >
                  {actions[a]}
                </button>
              ))}
            </div>
            <div className="manage-grid">
              <div>
                {action === 'Rebalance' && (
                  <>
                    <div className="row wrap">
                      <b>New range</b>
                      <Range value={range} onChange={setRange} />
                    </div>
                    {t.data && renderBand(t.data.lo, t.data.hi)}
                    <p>Move to a new NFT and reinvest fees. The old NFT will be empty.</p>
                  </>
                )}
                {action === 'ZapOut' && (
                  <div className="row">
                    <b>Receive</b>
                    <div className="seg">
                      {labels.map((l, i) => (
                        <button key={l} aria-pressed={input === i} onClick={() => setInput(i)}>
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {action === 'AddTo' && (
                  <Amount
                    inputId={'amount-' + id}
                    {...{ wallet, input, setInput, amount: value, setAmount: setValue }}
                  />
                )}
                {action === 'Compound' && (
                  <>
                    <Metric name="Fee value">≈ {num(fees, 6)} GNOT</Metric>
                    <p className={fees < gas ? 'warning' : 'good'}>
                      {fees < gas
                        ? 'Estimated gas exceeds accrued fees. Waiting may cost less.'
                        : 'Accrued fees exceed estimated gas.'}
                    </p>
                  </>
                )}
                {t.data && (
                  <>
                    <Metric name="Simulated swap">
                      {fmt(t.data.sold)} {labels[t.data.input]} → {fmt(t.data.received)}{' '}
                      {labels[1 - t.data.input]}
                    </Metric>
                    {action === 'ZapOut' && (
                      <Metric name="Estimated principal payout">
                        {fmt(t.data.total)} {labels[input]}
                      </Metric>
                    )}
                    <small>Excludes fee collection and withdrawal costs.</small>
                  </>
                )}
                {t.error && <p className="warning">{t.error}</p>}
              </div>
              <div>
                <Slippage {...{ slip, setSlip }} />
                <Metric name="Est. network fee">≈ {gas} GNOT</Metric>
                <p>{p.approved ? 'NFT approved' : 'NFT approval required'}</p>
                {err && <p className="warning">{err}</p>}
                <button
                  className="primary"
                  disabled={(!!wallet && wallet.owner !== p.owner) || (action === 'Compound' && !fees)}
                  onClick={ready}
                >
                  {!wallet
                    ? demoBuild
                      ? 'View address'
                      : 'Connect wallet'
                    : wallet.owner !== p.owner
                      ? 'Owner only'
                      : props.watch
                        ? 'Simulate ' + actions[action].toLowerCase()
                        : 'Review ' + actions[action].toLowerCase()}{' '}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
function App() {
  const [initial, setInitial] = useState(() => decodeStrategy(location.hash))
  const [network, change] = useState<Network>(initial || demoBuild ? 'Onyx' : 'Mainnet'),
    [page, go] = useState(location.hash === '#proof' ? 'Proof' : 'Earn'),
    [linkVersion, reloadLink] = useState(0),
    [owner, setOwner] = useState(initial || demoBuild ? deployer : ''),
    [connected, auth] = useState(false),
    [walletModal, modal] = useState(false),
    [review, setReview] = useState<Review>(),
    [slip, setSlip] = useState(100),
    [epoch, bump] = useState(0),
    [manual, setManual] = useState(''),
    [excluded, exclude] = useState<string[]>([]),
    [exitID, open] = useState(''),
    [receipt, receiptOf] = useState<{ hash: string; r: Review }>()
  useEffect(() => {
    const load = () => {
      const strategy = decodeStrategy(location.hash)
      if (document.querySelector('dialog[open]')) return
      if (location.hash === '#proof') {
        go('Proof')
        return
      }
      if (!strategy) return
      reloadLink((n) => n + 1)
      setInitial(strategy)
      go('Earn')
      change('Onyx')
      setOwner(deployer)
      auth(false)
      receiptOf(undefined)
      setSlip(100)
      bump((n) => n + 1)
    }
    window.addEventListener('hashchange', load)
    return () => window.removeEventListener('hashchange', load)
  }, [])
  useEffect(() => {
    if (!initial) return
    history.replaceState(null, '', location.pathname + location.search)
  }, [initial])
  const key = 'funnel-positions-' + network + '-' + owner
  const { data: confirmed, error: receiptError } = useRead(
    (sig) => fetchReceipt(network, receipt!.hash, sig),
    network + (receipt?.hash || ''),
    0,
    !!receipt,
  )
  const [tracked, track] = useState<string[]>([])
  useEffect(() => {
    try {
      track((JSON.parse(localStorage.getItem(key) || '[]') as string[]).filter(validID))
    } catch {
      track([])
    }
    exclude([])
    open('')
  }, [key])
  const add = (id: string, exit = false) => {
    if (!validID(id)) return
    const ids = [...new Set([id, ...tracked])]
    track(ids)
    exclude(excluded.filter((a) => a !== id))
    setManual('')
    open(exit ? id : '')
    go('Positions')
    try {
      localStorage.setItem(key, JSON.stringify(ids))
    } catch {}
  }
  const refresh = () => {
    clearDepth()
    bump((n) => n + 1)
  }
  useEffect(() => {
    if (page === 'Proof' && location.hash === '#proof')
      history.replaceState(null, '', location.pathname + location.search)
    window.scrollTo(0, 0)
  }, [page])
  useEffect(() => {
    if (!confirmed || !receipt) return
    refresh()
    if (receipt.r.calls[0].value.caller !== owner) return
    const ids = [...new Set([...confirmed.ids, ...tracked])]
    track(ids)
    try {
      localStorage.setItem(key, JSON.stringify(ids))
    } catch {}
  }, [confirmed])

  const { data: account, error } = useRead(
    (sig) => new Gno(network, sig).wallet(owner),
    [network, owner, epoch].join('/'),
    0,
    !!owner,
  )
  const scope = [key, epoch, page, connected, walletModal, slip, !!review].join('/')
  const current = useRef(scope)
  current.current = scope
  const wallet = account
  const props = {
    network,
    wallet,
    epoch,
    slip,
    setSlip,
    refresh,
    watch: !!owner && !connected,
    loadingWallet: !!owner && !account && !error,
    walletError: error,
    connect: () => modal(true),
    review: (r: Review) => {
      if (
        scope !== current.current ||
        !owner ||
        !r.calls.length ||
        r.calls.some((c) => c.value.caller !== owner)
      )
        return
      setReview({ ...r, readOnly: demoBuild || !connected })
    },
  }
  const ids = [...new Set([...tracked, ...(account?.ids || [])])].filter((i) => !excluded.includes(i))
  const bookKey = [key, epoch].join('/')
  const [holdings, setHoldings] = useState<{ key: string; items: Record<string, Holding> }>({
    key: '',
    items: {},
  })
  const report = useCallback(
    (p: Holding) => {
      setHoldings((old) => ({
        key: bookKey,
        items: { ...(old.key === bookKey ? old.items : {}), [p.id]: p },
      }))
    },
    [bookKey],
  )
  const mine =
    holdings.key === bookKey && owner
      ? ids.map((id) => holdings.items[id]).filter((p) => p && p.owner === owner)
      : []
  const [group, setGroup] = useState<string[]>([]),
    [batchError, batchFail] = useState(''),
    [loading, working] = useState(false)
  useEffect(() => {
    setGroup([])
    batchFail('')
  }, [key, epoch])
  const batch = async (action: 'ZapOut' | 'Compound') => {
    if (!wallet) return
    const at = Date.now()
    working(true)
    batchFail('')
    try {
      const api = new Gno(network)
      const positions = await Promise.all(group.map((id) => api.position(id)))
      const calls = positions.flatMap((p) =>
        manageCalls(p, wallet, action, { slip, input: 0, amount: 0n, range: 1000, weights: [100] }, at),
      )
      props.review({
        title: action === 'ZapOut' ? 'Exit to wugnot' : 'Reinvest fees',
        at,
        gas: 0.28 * group.length,
        calls,
        detail:
          'NFTs ' +
          group.map((i) => '#' + i).join(', ') +
          ' · ' +
          slip / 100 +
          '% tolerance · All calls succeed or revert together.',
      })
    } catch (e) {
      batchFail((e as Error).message)
    } finally {
      working(false)
    }
  }
  const home = networks[network].home
  return (
    <>
      {page === 'Earn' && <Waves />}
      <header>
        <div className="shell row top">
          <button className="brand" onClick={() => go('Earn')}>
            <img src="/mark.svg" width="35" alt="" />
            Funnel
          </button>
          <nav aria-label="Main">
            {['Earn', 'Positions', 'Pools', 'Proof'].map((p) => (
              <button key={p} aria-pressed={p === page} onClick={() => go(p)}>
                {p}
              </button>
            ))}
          </nav>
          {page === 'Proof' ? (
            <span className="proof-network">
              <ShieldCheck size={16} />
              Mainnet
            </span>
          ) : (
            <div className="controls">
              <div className="network">
                <i />
                {network}
                <ChevronDown size={14} />
                <select
                  aria-label="Network"
                  value={network}
                  onChange={(e) => {
                    change(e.target.value as Network)
                    receiptOf(undefined)
                    auth(false)
                    setOwner(demoBuild ? deployer : '')
                  }}
                >
                  <option>Mainnet</option>
                  <option>Onyx</option>
                </select>
              </div>
              <button className="wallet" onClick={props.connect}>
                <Wallet size={16} />
                {demoBuild ? 'View address' : connected ? short(owner) : 'Connect wallet'}
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="shell">
        {owner && (page === 'Earn' || page === 'Positions') && (
          <div className="row balance">
            <button className="link" onClick={props.connect}>
              {demoBuild ? 'Read only' : connected ? 'Connected' : 'Viewing'} · {short(owner)}
            </button>
            {demoBuild && <span className="view-mode">No signature or transfer</span>}
            <small className={demoBuild && account && page === 'Earn' ? 'funded' : undefined}>
              {error ||
                (!account
                  ? 'Reading balances…'
                  : fmt(account.native) +
                    '\u00a0GNOT  ·  ' +
                    fmt(account.balance[0]) +
                    '\u00a0wugnot  ·  ' +
                    fmt(account.balance[1]) +
                    '\u00a0GNS')}
            </small>
            <button
              className="icon"
              aria-label={page === 'Positions' ? 'Refresh balances and positions' : 'Refresh balances'}
              onClick={refresh}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        )}
        {receipt && page !== 'Proof' && (
          <section className="card compact">
            <div className="row">
              <b className="good">
                {confirmed ? 'Confirmed at block ' + confirmed.height : 'Submitted'} · {receipt.r.title}
              </b>
              <button className="icon" aria-label="Dismiss receipt" onClick={() => receiptOf(undefined)}>
                <X size={16} />
              </button>
            </div>
            <p>{receipt.r.detail}</p>
            <a
              className="link mono"
              href={
                networks[network].explorer +
                '/transactions/details?txhash=' +
                encodeURIComponent(receipt.hash)
              }
              target="_blank"
              rel="noreferrer"
            >
              {receipt.hash} ↗
            </a>
            {confirmed ? (
              <>
                <p>
                  {receipt.r.previous ? 'From #' + receipt.r.previous.id + ' · ' : ''}
                  {confirmed.ids.length
                    ? 'Minted ' + confirmed.ids.map((x) => '#' + x).join(', ') + ' · '
                    : ''}
                  {num(confirmed.gas)} gas used
                </p>
                <details>
                  <summary>Chain result</summary>
                  <pre>{confirmed.output.trim().replace(/\n{2,}/g, '\n')}</pre>
                </details>
                <button className="link" onClick={() => go('Positions')}>
                  Manage positions <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <p>{receiptError || 'Waiting for confirmation…'}</p>
            )}
          </section>
        )}
        <Activity mode={page === 'Earn' ? 'visible' : 'hidden'}>
          <Studio
            key={linkVersion}
            initial={initial}
            {...props}
            demo={() => {
              setOwner(deployer)
              auth(false)
              change('Onyx')
              receiptOf(undefined)
              refresh()
            }}
            openID={(id) => add(id, true)}
          />
        </Activity>
        {page === 'Earn' ? null : page === 'Proof' ? (
          <Proof />
        ) : page === 'Positions' ? (
          <>
            <div className="row heading positions-heading">
              <div>
                <h1>
                  Positions<span>.</span>
                </h1>
                <p>
                  {network} · {ids.length} tracked {ids.length === 1 ? 'position' : 'positions'}
                </p>
              </div>
              <form
                className="position-lookup"
                onSubmit={(e) => {
                  e.preventDefault()
                  add(manual)
                }}
              >
                <label htmlFor="lookup-id">Track a position</label>
                {!owner && (
                  <button
                    type="button"
                    className="icon"
                    aria-label="Refresh positions"
                    onClick={refresh}
                  >
                    <RefreshCw size={16} />
                  </button>
                )}
                <div className="row">
                  <input
                    id="lookup-id"
                    inputMode="numeric"
                    className="text"
                    aria-label="Position ID"
                    placeholder="NFT ID"
                    value={manual}
                    onChange={(e) => setManual(e.target.value)}
                  />
                  <button className="outline" disabled={!validID(manual)}>
                    Track <Plus size={16} />
                  </button>
                </div>
              </form>
            </div>
            {!ids.length && (
              <section className="card empty-positions">
                <h2>{props.loadingWallet ? 'Looking for positions…' : 'Track a GnoSwap NFT'}</h2>
                <p>
                  Enter its ID above or view an address to load Funnel v9 positions. Block mints are
                  saved on this device.
                </p>
                <button className="outline" onClick={props.connect}>
                  {demoBuild ? 'View address' : owner ? 'Change wallet' : 'Connect or view a wallet'}
                </button>
                {!owner && (
                  <button
                    className="link example"
                    onClick={() => {
                      change('Onyx')
                      receiptOf(undefined)
                      setOwner(deployer)
                      auth(false)
                      refresh()
                    }}
                  >
                    Try Onyx position #51
                  </button>
                )}
              </section>
            )}
            {mine.length > 1 && (
              <section className="card batch totals">
                <div>
                  <small>Owned positions in range</small>
                  <strong>
                    {mine.filter((p) => p.tick >= p.lo && p.tick < p.hi).length} / {mine.length}
                  </strong>
                </div>
                <div>
                  <small>Principal at pool price</small>
                  <strong>
                    ≈{' '}
                    {num(
                      mine.reduce((sum, p) => sum + (Number(p.x) * p.price + Number(p.y)) / 1e6, 0),
                      5,
                    )}{' '}
                    GNS
                  </strong>
                </div>
                <div>
                  <small>Unclaimed fees</small>
                  <strong>
                    ≈{' '}
                    {num(
                      mine.reduce((sum, p) => sum + (Number(p.f0) * p.price + Number(p.f1)) / 1e6, 0),
                      6,
                    )}{' '}
                    GNS
                  </strong>
                </div>
                <small>
                  Loaded positions for this address only. Excludes rewards, swap fees and gas.
                </small>
              </section>
            )}
            {wallet && mine.length > 1 && (
              <details className="card batch">
                <summary>Manage together</summary>
                <p>Choose up to five active NFTs owned by this address.</p>
                <div className="controls wrap">
                  {mine.map(({ id: i }) => (
                    <button
                      key={i}
                      className="outline"
                      disabled={loading || (!group.includes(i) && group.length >= 5)}
                      aria-pressed={group.includes(i)}
                      onClick={() =>
                        setGroup(group.includes(i) ? group.filter((x) => x !== i) : [...group, i])
                      }
                    >
                      #{i}
                    </button>
                  ))}
                </div>
                <Slippage {...{ slip, setSlip }} />
                <div className="controls wrap">
                  <button
                    className="outline"
                    disabled={loading || !group.length}
                    onClick={() => batch('Compound')}
                  >
                    Compound selected
                  </button>
                  <button
                    className="outline"
                    disabled={loading || !group.length}
                    onClick={() => batch('ZapOut')}
                  >
                    Exit selected to wugnot
                  </button>
                </div>
                {batchError && <p className="warning">{batchError}</p>}
              </details>
            )}
            <div className="positionGrid">
              {ids.map((id) => (
                <PositionCard
                  key={network + id + exitID}
                  id={id}
                  start={exitID === id}
                  props={props}
                  report={report}
                  remove={() => {
                    setGroup(group.filter((x) => x !== id))
                    exclude([...excluded, id])
                    const rest = tracked.filter((x) => x !== id)
                    track(rest)
                    localStorage.setItem(key, JSON.stringify(rest))
                  }}
                />
              ))}
            </div>
          </>
        ) : (
          <Pools {...{ network, epoch, refresh }} />
        )}
      </main>
      <footer className="shell row">
        <span>Funnel · {page === 'Proof' ? 'Mainnet' : network} · Unaudited</span>
        <a href={page === 'Proof' ? networks.Mainnet.home : home} target="_blank" rel="noreferrer">
          Open gnoweb <ArrowUpRight size={14} />
        </a>
      </footer>
      {walletModal && (
        <WalletDialog
          network={network}
          close={() => modal(false)}
          connected={owner}
          choose={(a, isWallet) => {
            modal(false)
            receiptOf(undefined)
            setOwner(a)
            auth(!demoBuild && isWallet)
            refresh()
            if (a && !isWallet) go('Positions')
          }}
        />
      )}
      {review && (
        <ReviewDialog
          native={wallet?.native}
          r={review}
          n={network}
          close={() => {
            setReview(undefined)
            refresh()
          }}
          done={(hash) => {
            receiptOf({ hash, r: review })
            setReview(undefined)
            refresh()
            window.scrollTo(0, 0)
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
