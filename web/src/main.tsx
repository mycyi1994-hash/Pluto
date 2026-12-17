import { TrackedStrategy } from './TrackedStrategy'
import { preflight } from './preflight'
import { PositionGuide, repository } from './Release'
import { PositionCard } from './PositionCard'
import { Dialog } from './Dialog'
import { WalletDialog, AccountTrigger } from './AccountMenu'
import { demoBuild } from './build'
import { decodeStrategy, exampleStrategy, type StrategyData } from './strategyData'
import { clearDepth } from './depthData'
import { Pools } from './Pools'
import { Proof } from './Proof'
import { reconcile, requiredNative } from './review'
import { simulate, receipt as fetchReceipt, resultIDs, execution } from './simulate'
import { Activity, useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ShieldCheck,
  RefreshCw,
  X,
  Plus,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import './style.css'
import './portfolio.css'
import './motion.css'
import { MotionNav, motionOK } from './Motion'
import {
  Call,
  deployer,
  Gno,
  readError,
  Holding,
  labels,
  manageCalls,
  Network,
  networks,
  previewV10,
  previewV11,
  onyxWallet,
  exitManyCalls,
  Quote,
  sign,
  ttl,
  validID,
} from './sdk'
import { num, short } from './Assets'
import { Metric, Slippage, Studio, useRead } from './Studio'
import { fmt } from './math'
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
function ReviewDialog({
  native,
  r,
  n,
  close,
  proof,
  tryOnyx,
  done,
}: {
  r: Review
  native?: bigint
  n: Network
  close: () => void
  proof: () => void
  tryOnyx: () => void
  done: (hash: string) => void
}) {
  const [busy, wait] = useState(false),
    [err, set] = useState(''),
    [now, tick] = useState(Date.now()),
    [accepted, accept] = useState(false)
  const costs = preflight(n, r.calls, native)
  const { data: simulation, error: rpcError } = useRead(
    (signal) => simulate(n, r.calls, signal),
    n + r.at,
    0,
    !costs.feeShort && costs.known,
  )
  const simulationError = !costs.known
    ? 'Refresh to check this address’s network balance.'
    : costs.feeShort
      ? 'This address cannot cover the wrap and simulation fee. No funds moved.'
      : rpcError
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
  const enough = required !== null && native !== undefined && native >= required && !costs.feeShort
  const submit = async () => {
    if (
      (onyxWallet && n === 'Mainnet') ||
      demoBuild ||
      r.readOnly ||
      !enough ||
      !verified ||
      !accepted ||
      remaining <= 0 ||
      busy
    )
      return
    if (!window.adena) {
      set('Reconnect your wallet.')
      return
    }
    wait(true)
    try {
      done(await sign(window.adena, n, r.calls, r.at))
    } catch (e) {
      set(readError(e))
      wait(false)
    }
  }
  return (
    <Dialog title={r.title} onClose={close} locked={busy}>
      <p>{r.detail}</p>
      <Metric name="Network">{n}</Metric>
      {r.calls.some((x) => x.value.func === 'ZapInBlocks' || x.value.func === 'ZapOutMany') && (
        <Metric name="Funnel v11">{r.calls.length} messages · 1 transaction</Metric>
      )}
      {simulation?.single?.strategy && (
        <>
          <Metric name="Simulated strategy">#{simulation.single.strategy}</Metric>
          <Metric name="Projected NFT IDs">
            {resultIDs(simulation.output)
              .map((id) => '#' + id)
              .join(' · ')}
          </Metric>
        </>
      )}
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
          <Metric name="Price impact">
            {q.impact < 0.001 && q.swap > 0n ? '<0.001%' : num(q.impact, 3) + '%'}
          </Metric>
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
      <Metric name="GNOT balance">{native === undefined ? 'Unavailable' : fmt(native) + ' GNOT'}</Metric>
      <Metric name="Simulation fee budget">{fmt(costs.fee)} GNOT</Metric>
      {simulation && (
        <Metric name="Gas used at reference rate">≈ {num(simulation.gas / 1e9, 4)} GNOT</Metric>
      )}
      <small>
        The simulation reserves a fee based on its gas limit. No fee is charged.
        {costs.reference !== undefined
          ? ' Strategy #1 also locked ' +
            fmt(costs.reference) +
            ' GNOT for storage. Actual deposits vary.'
          : ' Storage deposits depend on chain state.'}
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
                ? '· ' +
                  resultIDs(simulation.output).length +
                  (resultIDs(simulation.output).length === 1 ? ' new NFT' : ' new NFTs')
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
        <summary>
          {r.calls.length === 1 ? 'Review call' : 'Review all ' + r.calls.length + ' calls'}
        </summary>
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
          Experimental GnoSwap batch. Multiple NFTs are minted directly to you, outside Funnel’s index.
          Existing pool and router allowances used here are reset to zero. Save the NFT IDs from the
          receipt. {!demoBuild && 'Check the wallet simulation and gas limit.'}
        </p>
      )}
      {demoBuild || r.readOnly ? (
        <>
          <p>Read only · No signature or transfer</p>
          {q && n === 'Mainnet' && (
            <button className="primary" onClick={tryOnyx}>
              Preview on Onyx
            </button>
          )}
          {(verified || !!simulationError) && (
            <button className="outline simulation-receipts" onClick={proof}>
              <ShieldCheck size={17} aria-hidden /> View mainnet receipts
            </button>
          )}
        </>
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
function App() {
  const main = useRef<HTMLElement>(null)
  const [still, setStill] = useState(false)
  const [initial, setInitial] = useState(() => decodeStrategy(location.hash))
  const [network, change] = useState<Network>(
      initial?.network ?? (previewV10 || previewV11 ? 'Onyx' : 'Mainnet'),
    ),
    [page, setPage] = useState(location.hash === '#proof' ? 'Proof' : 'Studio'),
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
  const go = (next: string) => {
    const proof = next === 'Proof'
    if (proof !== (location.hash === '#proof')) {
      history.pushState(null, '', location.pathname + location.search + (proof ? '#proof' : ''))
    }
    setPage(next)
  }
  useEffect(() => {
    const load = () => {
      const strategy = decodeStrategy(location.hash)
      if (document.querySelector('dialog[open]')) return
      if (location.hash === '#proof') {
        setPage('Proof')
        return
      }
      if (!strategy) {
        setPage((current) => (current === 'Proof' ? 'Studio' : current))
        return
      }
      loadStrategy(strategy)
    }
    window.addEventListener('hashchange', load)
    return () => window.removeEventListener('hashchange', load)
  }, [])
  useEffect(() => {
    if (!initial || !decodeStrategy(location.hash)) return
    history.replaceState(null, '', location.pathname + location.search)
  }, [initial])
  const key = 'funnel-positions-' + network + '-' + owner
  const { data: confirmed, error: receiptError } = useRead(
    async (sig) => {
      const tx = await fetchReceipt(network, receipt!.hash, sig)
      // It is a valid receipt even when an unfamiliar result cannot be decoded.
      try {
        return { ...tx, single: execution(receipt!.r.calls, tx.output).single }
      } catch {
        return { ...tx, single: undefined }
      }
    },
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
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (motionOK())
      main.current?.animate([{ opacity: 0.62 }, { opacity: 1 }], { duration: 190, easing: 'ease-out' })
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
    !!owner && page !== 'Proof',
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
      setReview({ ...r, readOnly: demoBuild || !connected || (onyxWallet && network === 'Mainnet') })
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
      const calls =
        action === 'ZapOut' && wallet.version === 'v11' && positions.length > 1
          ? exitManyCalls(positions, wallet, 0, slip, at)
          : positions.flatMap((p) =>
              manageCalls(
                p,
                wallet,
                action,
                { slip, input: 0, amount: 0n, range: 1000, weights: [100] },
                at,
              ),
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
      batchFail(readError(e))
    } finally {
      working(false)
    }
  }
  const home = networks[network].home
  const showProof = () => go('Proof')
  const switchDemo = (next: Network) => {
    change(next)
    setOwner(deployer)
    setManual('')
    auth(false)
    receiptOf(undefined)
    refresh()
  }
  function loadStrategy(strategy: StrategyData) {
    setReview(undefined)
    setInitial(strategy)
    reloadLink((n) => n + 1)
    switchDemo(strategy.network)
    setSlip(100)
    go('Studio')
  }
  const example = !connected && owner === deployer
  return (
    <>
      {page === 'Studio' && <Waves />}
      <header>
        <div className="shell row top">
          <button className="brand" onClick={() => go('Studio')}>
            <img src="/mark.svg" width="35" alt="" />
            Funnel
          </button>
          <MotionNav label="Main">
            {['Studio', 'Positions', 'Pools', 'Proof'].map((p) => (
              <button key={p} aria-pressed={p === page} onClick={() => go(p)}>
                {p}
              </button>
            ))}
          </MotionNav>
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
              <AccountTrigger {...{ owner, connected }} onClick={props.connect} />
            </div>
          )}
        </div>
      </header>
      <main className="shell" ref={main}>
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
                {receipt.r.quote && confirmed.single && (
                  <Metric name="Returned to wallet">
                    {fmt(confirmed.single.refundX)} wugnot · {fmt(confirmed.single.refundY)} GNS
                  </Metric>
                )}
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
        <Activity mode={page === 'Studio' ? 'visible' : 'hidden'}>
          <Studio
            key={linkVersion}
            initial={initial}
            loadStrategy={loadStrategy}
            proof={showProof}
            {...props}
            demo={() => switchDemo('Onyx')}
            openID={(id) => add(id, true)}
          />
        </Activity>
        {page === 'Studio' ? null : page === 'Proof' ? (
          <Proof copy={() => loadStrategy(exampleStrategy)} />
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
                  <button
                    type="button"
                    className="icon"
                    aria-label="Refresh positions"
                    onClick={refresh}
                  >
                    <RefreshCw size={16} />
                  </button>
                </div>
              </form>
            </div>
            {error && (
              <div role="alert" className="warning row wrap">
                Could not load address balances.{' '}
                <button className="outline" onClick={refresh}>
                  Retry
                </button>
              </div>
            )}
            <TrackedStrategy key={key} network={network} owner={owner} epoch={epoch} add={add} />
            {example && <PositionGuide network={network} proof={showProof} select={switchDemo} />}
            {!ids.length && (
              <section className="card empty-positions">
                <h2>{props.loadingWallet ? 'Looking for positions…' : 'Track a GnoSwap NFT'}</h2>
                <p>
                  Enter its ID above or view an address to load Funnel positions. Block mints are saved
                  on this device.
                </p>
                <button className="outline" onClick={props.connect}>
                  {demoBuild ? 'View address' : owner ? 'Change wallet' : 'Connect or view a wallet'}
                </button>
                {!owner && (
                  <button className="link example" onClick={() => switchDemo('Onyx')}>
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
                <p>
                  Choose up to {wallet.version === 'v11' ? 'nine' : 'five'} active NFTs owned by this
                  address.
                </p>
                <div className="controls wrap">
                  {mine.map(({ id: i }) => (
                    <button
                      key={i}
                      className="outline"
                      disabled={
                        loading ||
                        (!group.includes(i) && group.length >= (wallet.version === 'v11' ? 9 : 5))
                      }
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
                    disabled={loading || !group.length || group.length > 5}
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
                  viewer={owner}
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
                    try {
                      localStorage.setItem(key, JSON.stringify(rest))
                    } catch {}
                  }}
                />
              ))}
            </div>
          </>
        ) : (
          <Pools {...{ network, epoch, refresh }} />
        )}
      </main>
      <footer className="shell row wrap">
        <span>
          Funnel · {page === 'Proof' ? 'Mainnet' : network}
          {previewV10 && page !== 'Proof' && network === 'Onyx' && ' · Early v10 preview'} · Unaudited
        </span>
        <div className="controls wrap">
          <button
            className="motion-toggle"
            aria-pressed={still}
            onClick={() => {
              document.documentElement.toggleAttribute('data-still', !still)
              if (!still) {
                for (const animation of document.getAnimations()) {
                  if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish()
                }
              }
              setStill(!still)
            }}
          >
            {still ? 'Resume motion' : 'Pause motion'}
          </button>
          <a href={repository + '/web'} target="_blank" rel="noreferrer">
            Studio docs <ArrowUpRight size={14} />
          </a>
          <a href={page === 'Proof' ? networks.Mainnet.home : home} target="_blank" rel="noreferrer">
            Open gnoweb <ArrowUpRight size={14} />
          </a>
        </div>
      </footer>
      {walletModal && (
        <WalletDialog
          network={network}
          close={() => modal(false)}
          {...{ owner, connected, account, error, refresh }}
          positions={() => {
            modal(false)
            go('Positions')
          }}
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
          tryOnyx={() => {
            if (review.quote) loadStrategy({ ...review.quote.s, network: 'Onyx' })
          }}
          native={wallet?.native}
          r={review}
          proof={() => {
            setReview(undefined)
            showProof()
          }}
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
            if (motionOK())
              main.current?.animate([{ opacity: 0.62 }, { opacity: 1 }], {
                duration: 190,
                easing: 'ease-out',
              })
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
